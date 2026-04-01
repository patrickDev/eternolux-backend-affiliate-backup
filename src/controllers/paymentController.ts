// src/controllers/paymentController.ts
import { Request, Response } from "express";
import { getAuth }           from "@clerk/express";
import Stripe                from "stripe";
import { getDb }             from "../db/client";
import { products, orders }  from "../db/schema";
import { eq, inArray }       from "drizzle-orm";

// ── Stripe client ─────────────────────────────────────────────────────────────
function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { apiVersion: "2026-02-25.clover" });
}

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/payments/create-intent
// Creates a Stripe PaymentIntent and returns the clientSecret to the frontend.
// ═════════════════════════════════════════════════════════════════════════════
export async function createPaymentIntent(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) {
      res.status(401).json({ success: false, message: "Not authenticated" });
      return;
    }

    const { amount, currency = "usd", customerInfo, orderId, items, shipping, tax, discount } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, message: "items are required to price securely" });
      return;
    }

    const toCents = (value: any, field: string): number => {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0) {
        throw new Error(`Invalid ${field}`);
      }
      return Math.round(num * 100);
    };

    const normalizedItems = items.map((item: any) => ({
      productId: String(item.productId ?? ""),
      quantity:  Number(item.quantity),
    }));

    if (normalizedItems.some((i) => !i.productId || !Number.isFinite(i.quantity) || i.quantity <= 0)) {
      res.status(400).json({ success: false, message: "Each item must include productId and quantity > 0" });
      return;
    }

    const database = getDb();
    const productIds = [...new Set(normalizedItems.map((i) => i.productId))];
    const productRows = await database
      .select()
      .from(products)
      .where(inArray(products.productId, productIds));

    if (productRows.length !== productIds.length) {
      res.status(400).json({ success: false, message: "One or more products are invalid" });
      return;
    }

    const unavailable = productRows.find((p) => p.status !== "active");
    if (unavailable) {
      res.status(400).json({ success: false, message: "One or more products are not available" });
      return;
    }

    const productMap = new Map(productRows.map((p) => [p.productId, p]));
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

    const expectedTotalCents = Math.max(0, subtotalCents + shippingCents + taxCents - discountCents);
    if (amount !== undefined) {
      const providedCents = Math.round(Number(amount));
      if (!Number.isFinite(providedCents) || providedCents !== expectedTotalCents) {
        res.status(400).json({ success: false, message: "Amount mismatch" });
        return;
      }
    }

    if (expectedTotalCents < 50) {
      res.status(400).json({ success: false, message: "Invalid amount — must be at least 50 cents" });
      return;
    }

    const stripe = getStripe();

    const paymentIntent = await stripe.paymentIntents.create({
      amount:   expectedTotalCents,
      currency,
      metadata: {
        clerkId,
        orderId:   orderId   ?? "",
        email:     customerInfo?.email     ?? "",
        firstName: customerInfo?.firstName ?? "",
        lastName:  customerInfo?.lastName  ?? "",
      },
      // Automatically use saved payment methods if customer returns
      automatic_payment_methods: { enabled: true },
    });

    console.log(`✅ PaymentIntent created: ${paymentIntent.id} — $${(amount / 100).toFixed(2)}`);

    res.status(201).json({
      success:      true,
      clientSecret: paymentIntent.client_secret,
      intentId:     paymentIntent.id,
    });
  } catch (err: any) {
    console.error("❌ createPaymentIntent:", err.message);
    res.status(500).json({ success: false, message: err.message ?? "Failed to create payment intent" });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/payments/webhook
// Stripe sends events here — must use raw body (registered before express.json)
// ═════════════════════════════════════════════════════════════════════════════
export async function stripeWebhook(req: Request, res: Response): Promise<void> {
  const sig     = req.headers["stripe-signature"] as string;
  const secret  = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secret) {
    console.error("❌ STRIPE_WEBHOOK_SECRET is not set");
    res.status(500).json({ error: "Webhook secret not configured" });
    return;
  }

  let event: Stripe.Event;

  try {
    const stripe = getStripe();
    event        = stripe.webhooks.constructEvent(req.body, sig, secret);
  } catch (err: any) {
    console.warn("⚠️ Invalid Stripe webhook signature:", err.message);
    res.status(400).json({ error: "Invalid webhook signature" });
    return;
  }

  console.log(`📨 Stripe webhook: ${event.type}`);

  switch (event.type) {
    case "payment_intent.succeeded": {
      const pi      = event.data.object as Stripe.PaymentIntent;
      const orderId = pi.metadata?.orderId;
      console.log(`✅ payment_intent.succeeded: ${pi.id} — $${(pi.amount / 100).toFixed(2)}`);
      if (orderId) {
        const now = new Date().toISOString();
        await getDb()
          .update(orders)
          .set({ paymentStatus: "paid", status: "processing", paidAt: now, updatedAt: now })
          .where(eq(orders.orderId, orderId))
          .catch((err: Error) => console.error("[webhook] Failed to mark order paid:", err.message));
      }
      break;
    }
    case "payment_intent.payment_failed": {
      const pi      = event.data.object as Stripe.PaymentIntent;
      const orderId = pi.metadata?.orderId;
      console.log(`❌ payment_intent.payment_failed: ${pi.id}`);
      if (orderId) {
        const now = new Date().toISOString();
        await getDb()
          .update(orders)
          .set({ paymentStatus: "failed", status: "cancelled", updatedAt: now })
          .where(eq(orders.orderId, orderId))
          .catch((err: Error) => console.error("[webhook] Failed to mark order failed:", err.message));
      }
      break;
    }
    default:
      console.log(`ℹ️ Unhandled Stripe event: ${event.type}`);
  }

  // Always 200 — prevents Stripe from retrying
  res.status(200).json({ received: true });
}

export async function confirmPayment(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const { paymentIntentId } = req.body;
    const stripe              = getStripe();

    // ✅ Expand charges to get card details
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ["charges.data.payment_method_details"],
    });

    if (paymentIntent.metadata?.clerkId !== clerkId) {
      res.status(403).json({ success: false, message: "Payment does not belong to this user" });
      return;
    }

    if (paymentIntent.status !== "succeeded") {
      res.status(400).json({ success: false, message: `Payment status: ${paymentIntent.status}` });
      return;
    }

    // Extract card details from expanded charges
    const charge  = (paymentIntent as any).charges?.data?.[0];
    const card    = charge?.payment_method_details?.card;
    const wallet  = card?.wallet?.type ?? null;

    console.log(`✅ Payment confirmed: ${paymentIntentId}`);

    res.status(200).json({
      success:  true,
      intentId: paymentIntent.id,
      amount:   paymentIntent.amount,
      status:   paymentIntent.status,
      last4:    card?.last4 ?? null,
      brand:    card?.brand ?? null,
      wallet:   wallet,
    });
  } catch (err: any) {
    console.error("❌ confirmPayment:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
}
