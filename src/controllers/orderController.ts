// src/controllers/orderController.ts
import { Request, Response } from "express";
import { getAuth }           from "@clerk/express";
import Stripe                from "stripe";
import { getDb }             from "../db/client";
import { orders, orderItems, users, products } from "../db/schema";
import { eq, and, desc, inArray, sql } from "drizzle-orm";
import { sendOrderConfirmation }       from "../services/emailService";

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { apiVersion: "2026-02-25.clover" });
}

// ─── Helper: resolve internal userId from clerkId ─────────────────────────────
async function resolveUserId(clerkId: string): Promise<string | null> {
  const database = getDb();
  const user     = await database.query.users.findFirst({
    where: eq(users.clerkId, clerkId),
  });
  return user?.userId ?? null;
}

// ─── Helper: generate order number ───────────────────────────────────────────
function generateOrderNumber(): string {
  return `EL-${Math.floor(100000 + Math.random() * 900000)}`;
}

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/orders
// Called after Stripe payment succeeds. Creates order + orderItems rows.
//
// Body: {
//   orderNumber?,
//   paymentIntentId?,
//   paymentMethod?,
//   customerInfo: { firstName, lastName, email, phone, address, city, state, zip },
//   items: [{ productId, name, price, quantity, imageUrl?, sku? }],
//   subtotal, shipping, tax, total,
//   discount?,
// }
// ═════════════════════════════════════════════════════════════════════════════
export async function createOrder(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const userId = await resolveUserId(clerkId);
    if (!userId) {
      res.status(404).json({ success: false, message: "User not found — run /api/register/sync first" });
      return;
    }

    const {
      orderNumber:     rawOrderNumber,
      paymentIntentId,
      paymentMethod,
      customerInfo,
      items,
      subtotal,
      shipping,
      tax,
      total,
      discount,
    } = req.body;

    if (!customerInfo || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, message: "customerInfo and items are required" });
      return;
    }

    const database    = getDb();
    const toCents = (value: any, field: string): number => {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0) {
        throw new Error(`Invalid ${field}`);
      }
      return Math.round(num * 100);
    };

    // Validate and normalize items
    const normalizedItems = items.map((item: any) => ({
      productId: String(item.productId ?? ""),
      quantity:  Number(item.quantity),
    }));

    if (normalizedItems.some((i) => !i.productId || !Number.isFinite(i.quantity) || i.quantity <= 0)) {
      res.status(400).json({ success: false, message: "Each item must include productId and quantity > 0" });
      return;
    }

    const productIds = [...new Set(normalizedItems.map((i) => i.productId))];
    const productRows = await database
      .select()
      .from(products)
      .where(inArray(products.productId, productIds));

    if (productRows.length !== productIds.length) {
      res.status(400).json({ success: false, message: "One or more products are invalid" });
      return;
    }

    const productMap = new Map(productRows.map((p) => [p.productId, p]));
    const unavailable = productRows.find((p) => p.status !== "active");
    if (unavailable) {
      res.status(400).json({ success: false, message: "One or more products are not available" });
      return;
    }

    const subtotalCents = normalizedItems.reduce((sum, item) => {
      const product = productMap.get(item.productId)!;
      const priceCents = Math.round(Number(product.price) * 100);
      return sum + priceCents * item.quantity;
    }, 0);

    let shippingCents = 0;
    let taxCents = 0;
    let discountCents = 0;
    try {
      shippingCents = shipping !== undefined ? toCents(shipping, "shipping") : 0;
      taxCents = tax !== undefined ? toCents(tax, "tax") : 0;
      discountCents = discount !== undefined ? toCents(discount, "discount") : 0;
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
      return;
    }

    let subtotalInputCents: number | undefined;
    if (subtotal !== undefined) {
      try {
        subtotalInputCents = toCents(subtotal, "subtotal");
      } catch (err: any) {
        res.status(400).json({ success: false, message: err.message });
        return;
      }
      if (subtotalInputCents !== subtotalCents) {
        res.status(400).json({ success: false, message: "Subtotal mismatch" });
        return;
      }
    }

    const totalCents = Math.max(0, subtotalCents + shippingCents + taxCents - discountCents);
    if (total !== undefined) {
      let totalInputCents: number;
      try {
        totalInputCents = toCents(total, "total");
      } catch (err: any) {
        res.status(400).json({ success: false, message: err.message });
        return;
      }
      if (totalInputCents !== totalCents) {
        res.status(400).json({ success: false, message: "Total mismatch" });
        return;
      }
    }

    const orderNumber = rawOrderNumber ?? generateOrderNumber();
    const now         = new Date().toISOString();

    // ── Insert order ───────────────────────────────────────────────────────
    const [order] = await database
      .insert(orders)
      .values({
        userId,
        clerkId,
        orderNumber,
        paymentIntentId: paymentIntentId ?? null,
        paymentMethod:   paymentMethod   ?? "stripe",
        subtotal:        (subtotalCents / 100).toFixed(2),
        tax:             (taxCents / 100).toFixed(2),
        shipping:        (shippingCents / 100).toFixed(2),
        total:           (totalCents / 100).toFixed(2),
        discount:        discountCents ? (discountCents / 100).toFixed(2) : null,
        status:          "pending",
        paymentStatus:   paymentIntentId ? "paid" : "pending",
        paidAt:          paymentIntentId ? now : null,

        // Shipping address snapshot
        shippingAddressId: customerInfo.addressId  ?? crypto.randomUUID(),
        shippingFirstName: customerInfo.firstName  ?? "",
        shippingLastName:  customerInfo.lastName   ?? "",
        shippingPhone:     customerInfo.phone      ?? "",
        shippingStreet:    customerInfo.address    ?? "",
        shippingStreet2:   customerInfo.address2   ?? null,
        shippingCity:      customerInfo.city       ?? "",
        shippingState:     customerInfo.state      ?? "",
        shippingZipCode:   customerInfo.zip        ?? "",
        shippingCountry:   customerInfo.country    ?? "US",

        // Billing defaults to shipping unless provided separately
        billingAddressId: customerInfo.billingAddressId ?? customerInfo.addressId  ?? crypto.randomUUID(),
        billingFirstName: customerInfo.billingFirstName ?? customerInfo.firstName  ?? "",
        billingLastName:  customerInfo.billingLastName  ?? customerInfo.lastName   ?? "",
        billingPhone:     customerInfo.billingPhone     ?? customerInfo.phone      ?? "",
        billingStreet:    customerInfo.billingAddress   ?? customerInfo.address    ?? "",
        billingStreet2:   customerInfo.billingAddress2  ?? customerInfo.address2   ?? null,
        billingCity:      customerInfo.billingCity      ?? customerInfo.city       ?? "",
        billingState:     customerInfo.billingState     ?? customerInfo.state      ?? "",
        billingZipCode:   customerInfo.billingZip       ?? customerInfo.zip        ?? "",
        billingCountry:   customerInfo.billingCountry   ?? customerInfo.country    ?? "US",
      })
      .returning();

    // ── Insert order items ─────────────────────────────────────────────────
    const itemRows = normalizedItems.map((item) => {
      const product = productMap.get(item.productId)!;
      const priceCents = Math.round(Number(product.price) * 100);
      return {
        orderId:      order.orderId,
        productId:    item.productId,
        productName:  String(product.name ?? ""),
        productImage: String(product.imageUrl ?? ""),
        productSku:   String(product.sku ?? ""),
        quantity:     item.quantity,
        price:        (priceCents / 100).toFixed(2),
        subtotal:     ((priceCents * item.quantity) / 100).toFixed(2),
      };
    });

    const insertedItems = await database
      .insert(orderItems)
      .values(itemRows)
      .returning();

    console.log(`✅ Order created: ${orderNumber} — ${items.length} items — $${total}`);

    // ── Send order confirmation email (non-blocking) ───────────────────────
    sendOrderConfirmation({
      orderNumber,
      customerFirstName: customerInfo.firstName ?? "",
      customerLastName:  customerInfo.lastName  ?? "",
      customerEmail:     customerInfo.email      ?? "",
      items: insertedItems.map((i) => ({
        productName:  i.productName,
        productSku:   i.productSku,
        quantity:     i.quantity,
        price:        i.price,
        subtotal:     i.subtotal,
        productImage: i.productImage ?? "",
      })),
      subtotal:       (subtotalCents / 100).toFixed(2),
      shipping:       (shippingCents / 100).toFixed(2),
      tax:            (taxCents / 100).toFixed(2),
      total:          (totalCents / 100).toFixed(2),
      paymentMethod:  paymentMethod ?? undefined,
      shippingAddress: {
        street:  customerInfo.address ?? "",
        city:    customerInfo.city    ?? "",
        state:   customerInfo.state   ?? "",
        zip:     customerInfo.zip     ?? "",
        country: customerInfo.country ?? "US",
      },
    }).catch((err) => console.error("❌ Email send error:", err.message));

    res.status(201).json({
      success: true,
      data:    { ...order, items: insertedItems },
    });
  } catch (err: any) {
    console.error("❌ createOrder:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't process your order at this time. Please try again or contact support if the issue persists.",
      code: "CREATE_ORDER_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// GET /api/orders
// Returns all orders for the signed-in user, newest first, with items.
// ═════════════════════════════════════════════════════════════════════════════
export async function getOrders(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database   = getDb();
    const userOrders = await database.query.orders.findMany({
      where:   eq(orders.clerkId, clerkId),
      orderBy: [desc(orders.createdAt)],
      with:    { orderItems: true },
    });

    res.status(200).json({ success: true, data: userOrders });
  } catch (err: any) {
    console.error("❌ getOrders:", err.message);
    res.status(500).json({
      success: false,
      message: "We're having trouble loading your orders. Please refresh the page or try again later.",
      code: "GET_ORDERS_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// GET /api/orders/:id
// Returns a single order with items. Verifies ownership via clerkId.
// ═════════════════════════════════════════════════════════════════════════════
export async function getOrderById(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const orderId  = String(req.params.id);
    const database = getDb();

    const order = await database.query.orders.findFirst({
      where: and(
        eq(orders.orderId, orderId),
        eq(orders.clerkId, clerkId),     // ownership check
      ),
      with: { orderItems: true },
    });

    if (!order) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }

    res.status(200).json({ success: true, data: order });
  } catch (err: any) {
    console.error("❌ getOrderById:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't load this order. Please try again.",
      code: "GET_ORDER_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// PATCH /api/orders/:id/cancel
// Cancels an order if it is still in a cancellable state (pending/processing).
// ═════════════════════════════════════════════════════════════════════════════
export async function cancelOrder(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const orderId  = String(req.params.id);
    const database = getDb();

    const order = await database.query.orders.findFirst({
      where: and(
        eq(orders.orderId, orderId),
        eq(orders.clerkId, clerkId),
      ),
    });

    if (!order) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }

    const cancellable = ["pending", "processing"];
    if (!cancellable.includes(order.status)) {
      res.status(400).json({
        success: false,
        message: `Order cannot be cancelled — current status: ${order.status}`,
      });
      return;
    }

    const now     = new Date().toISOString();
    const patch: Record<string, any> = { status: "cancelled", updatedAt: now };

    // Issue Stripe refund if the order was already paid
    if (order.paymentIntentId && order.paymentStatus === "paid") {
      try {
        const stripe = getStripe();
        await stripe.refunds.create({ payment_intent: order.paymentIntentId });
        patch.paymentStatus = "refunded";
        console.log(`💸 Refund issued for: ${order.paymentIntentId}`);
      } catch (refundErr: any) {
        console.error("❌ Stripe refund failed:", refundErr.message);
        res.status(502).json({ success: false, message: "Could not process refund — cancellation aborted" });
        return;
      }
    }

    const [updated] = await database
      .update(orders)
      .set(patch)
      .where(eq(orders.orderId, orderId))
      .returning();

    console.log(`🚫 Order cancelled: ${order.orderNumber}`);
    res.status(200).json({ success: true, data: updated });
  } catch (err: any) {
    console.error("❌ cancelOrder:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't cancel your order. Please contact our support team for assistance.",
      code: "CANCEL_ORDER_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// PATCH /api/orders/:id/payment-status
// Updates paymentStatus. Sets paidAt when transitioning to "paid".
// Typically called by the Stripe webhook after payment_intent.succeeded.
//
// Body: { paymentStatus: "paid" | "failed" | "refunded" }
// ═════════════════════════════════════════════════════════════════════════════
export async function updatePaymentStatus(req: Request, res: Response): Promise<void> {
  try {
    const orderId       = String(req.params.id);
    const paymentStatus = String(req.body.paymentStatus ?? "");
    const validStatuses = ["pending", "paid", "failed", "refunded"];

    if (!validStatuses.includes(paymentStatus)) {
      res.status(400).json({
        success: false,
        message: `Invalid paymentStatus. Must be one of: ${validStatuses.join(", ")}`,
      });
      return;
    }

    const database = getDb();
    const now      = new Date().toISOString();

    const existing = await database.query.orders.findFirst({
      where: eq(orders.orderId, orderId),
    });

    if (!existing) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }

    const [updated] = await database
      .update(orders)
      .set({
        paymentStatus: paymentStatus as "pending" | "paid" | "failed" | "refunded",
        // Auto-advance order status based on payment outcome
        status:    paymentStatus === "paid"   ? "processing"
                 : paymentStatus === "failed" ? "cancelled"
                 : existing.status,
        // Stamp paidAt only when transitioning to paid
        paidAt:    paymentStatus === "paid" ? now : existing.paidAt,
        updatedAt: now,
      })
      .where(eq(orders.orderId, orderId))
      .returning();

    console.log(`💳 Payment status: ${existing.orderNumber} → ${paymentStatus}`);
    res.status(200).json({ success: true, data: updated });
  } catch (err: any) {
    console.error("❌ updatePaymentStatus:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't update the payment status. Please contact support.",
      code: "UPDATE_PAYMENT_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// GET /api/orders/admin   (requires INTERNAL_API_KEY)
// Returns ALL orders across all users, newest first, with items.
// ═════════════════════════════════════════════════════════════════════════════
export async function getAllOrdersAdmin(req: Request, res: Response): Promise<void> {
  try {
    const database = getDb();

    const page  = Math.max(1, parseInt(String(req.query.page  ?? 1), 10));
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? 50), 10)));
    const offset = (page - 1) * limit;

    const statusFilter = req.query.status as string | undefined;

    const allOrders = await database.query.orders.findMany({
      where:   statusFilter ? eq(orders.status, statusFilter as any) : undefined,
      orderBy: [desc(orders.createdAt)],
      limit,
      offset,
      with:    { orderItems: true },
    });

    // Attach basic user info (email, name) via clerkId lookup
    const clerkIds = [...new Set(allOrders.map(o => o.clerkId))];
    const userRows = clerkIds.length
      ? await database.query.users.findMany({
          where: inArray(users.clerkId, clerkIds),
        })
      : [];
    const userMap = new Map(userRows.map(u => [u.clerkId, u]));

    const enriched = allOrders.map(o => ({
      ...o,
      customer: userMap.get(o.clerkId) ?? null,
    }));

    const [{ count }] = await database
      .select({ count: sql<number>`count(*)` })
      .from(orders);

    res.status(200).json({
      success: true,
      data:    enriched,
      meta:    { total: Number(count), page, limit },
    });
  } catch (err: any) {
    console.error("❌ getAllOrdersAdmin:", err.message);
    res.status(500).json({ success: false, message: "Failed to load orders." });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// PATCH /api/orders/admin/:id/status   (requires INTERNAL_API_KEY)
// Updates order status: pending → processing → shipped → delivered | cancelled
// ═════════════════════════════════════════════════════════════════════════════
export async function updateOrderStatusAdmin(req: Request, res: Response): Promise<void> {
  try {
    const orderId = String(req.params.id);
    const { status, trackingNumber, carrier } = req.body ?? {};

    const valid = ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"];
    if (!valid.includes(status)) {
      res.status(400).json({ success: false, message: `Invalid status. Must be: ${valid.join(", ")}` });
      return;
    }

    const database = getDb();
    const existing = await database.query.orders.findFirst({ where: eq(orders.orderId, orderId) });
    if (!existing) { res.status(404).json({ success: false, message: "Order not found" }); return; }

    const patch: Record<string, any> = { status, updatedAt: new Date() };
    if (trackingNumber !== undefined) patch.trackingNumber = trackingNumber;
    if (carrier        !== undefined) patch.carrier        = carrier;

    const [updated] = await database
      .update(orders)
      .set(patch)
      .where(eq(orders.orderId, orderId))
      .returning();

    console.log(`📦 Admin status update: ${existing.orderNumber} → ${status}`);
    res.status(200).json({ success: true, data: updated });
  } catch (err: any) {
    console.error("❌ updateOrderStatusAdmin:", err.message);
    res.status(500).json({ success: false, message: "Failed to update order status." });
  }
}
