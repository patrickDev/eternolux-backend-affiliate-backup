// src/controllers/cartController.ts
import { Request, Response } from "express";
import { getAuth }           from "@clerk/express";
import { getDb }                from "../db/client";
import { cartItems, users, products } from "../db/schema";
import { eq, and }           from "drizzle-orm";

// ─── Helper: resolve internal userId from clerkId ─────────────────────────────
async function resolveUserId(clerkId: string): Promise<string | null> {
  const database = getDb();
  const user     = await database.query.users.findFirst({
    where: eq(users.clerkId, clerkId),
  });
  return user?.userId ?? null;
}

// ═════════════════════════════════════════════════════════════════════════════
// GET /api/cart
// Returns all cart items for the signed-in user with product details.
// ═════════════════════════════════════════════════════════════════════════════
export async function getCart(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();
    const items    = await database.query.cartItems.findMany({
      where: eq(cartItems.clerkId, clerkId),
      with:  { product: true },
    });

    res.status(200).json({ success: true, data: items });
  } catch (err: any) {
    console.error("❌ GET /cart:", err.message);
    res.status(500).json({
      success: false,
      message: "We're having trouble loading your cart. Please try again in a moment.",
      code: "CART_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/cart
// Adds a product to the cart. If it already exists, increments quantity.
//
// Body: { productId, quantity? }
// ═════════════════════════════════════════════════════════════════════════════
export async function addToCart(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const { productId, quantity = 1 } = req.body;
    if (!productId) {
      res.status(400).json({ success: false, message: "productId is required" });
      return;
    }

    const database = getDb();

    // Resolve internal userId (needed for FK)
    const userId = await resolveUserId(clerkId);
    if (!userId) {
      res.status(404).json({
        success: false,
        message: "Please refresh the page and try again. If the problem persists, try logging out and back in.",
        code: "USER_NOT_SYNCED"
      });
      return;
    }

    // Verify product exists and is active
    const product = await database.query.products.findFirst({
      where: eq(products.productId, productId),
    });
    if (!product) {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    if (product.status !== "active") {
      res.status(400).json({ success: false, message: "Product is no longer available" });
      return;
    }

    // Check if item already in cart — query by clerkId for speed
    const existing = await database.query.cartItems.findFirst({
      where: and(
        eq(cartItems.clerkId,   clerkId),
        eq(cartItems.productId, productId),
      ),
    });

    if (existing) {
      // Increment quantity
      const [updated] = await database
        .update(cartItems)
        .set({
          quantity:  existing.quantity + Number(quantity),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(cartItems.cartItemId, existing.cartItemId))
        .returning();

      res.status(200).json({ success: true, data: updated });
      return;
    }

    // Insert new cart item — snapshot price at time of adding
    const [inserted] = await database
      .insert(cartItems)
      .values({
        userId,
        clerkId,
        productId,
        quantity: Number(quantity),
        price:    String(product.price),
      })
      .returning();

    console.log(`🛒 Added to cart: ${product.name} (x${quantity}) for ${clerkId}`);
    res.status(201).json({ success: true, data: inserted });
  } catch (err: any) {
    console.error("❌ POST /cart:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't add this item to your cart. Please try again.",
      code: "ADD_TO_CART_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// PATCH /api/cart/:productId
// Updates the quantity of a cart item. Removes it if quantity <= 0.
//
// Body: { quantity }
// ═════════════════════════════════════════════════════════════════════════════
export async function updateCartItem(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const productId = String(req.params.productId);
    const quantity  = Number(req.body.quantity);
    const database  = getDb();

    const existing = await database.query.cartItems.findFirst({
      where: and(
        eq(cartItems.clerkId,   clerkId),
        eq(cartItems.productId, productId),
      ),
    });

    if (!existing) {
      res.status(404).json({ success: false, message: "Item not in cart" });
      return;
    }

    // Remove if quantity is 0 or less
    if (quantity <= 0) {
      await database
        .delete(cartItems)
        .where(eq(cartItems.cartItemId, existing.cartItemId));

      res.status(200).json({ success: true, data: null, message: "Item removed from cart" });
      return;
    }

    const [updated] = await database
      .update(cartItems)
      .set({ quantity, updatedAt: new Date().toISOString() })
      .where(eq(cartItems.cartItemId, existing.cartItemId))
      .returning();

    res.status(200).json({ success: true, data: updated });
  } catch (err: any) {
    console.error("❌ PATCH /cart/:productId:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't update your cart. Please try again.",
      code: "UPDATE_CART_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// DELETE /api/cart/:productId
// Removes a single item from the cart.
// ═════════════════════════════════════════════════════════════════════════════
export async function removeFromCart(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const productId = String(req.params.productId);
    const database  = getDb();

    const existing = await database.query.cartItems.findFirst({
      where: and(
        eq(cartItems.clerkId,   clerkId),
        eq(cartItems.productId, productId),
      ),
    });

    if (!existing) {
      res.status(404).json({ success: false, message: "Item not in cart" });
      return;
    }

    await database
      .delete(cartItems)
      .where(eq(cartItems.cartItemId, existing.cartItemId));

    console.log(`🗑️ Cart item removed: ${productId} for ${clerkId}`);
    res.status(200).json({ success: true, message: "Item removed from cart" });
  } catch (err: any) {
    console.error("❌ DELETE /cart/:productId:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't remove this item. Please try again.",
      code: "REMOVE_FROM_CART_ERROR"
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// DELETE /api/cart
// Clears the entire cart for the signed-in user.
// ═════════════════════════════════════════════════════════════════════════════
export async function clearCart(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();
    await database
      .delete(cartItems)
      .where(eq(cartItems.clerkId, clerkId));

    console.log(`🧹 Cart cleared for ${clerkId}`);
    res.status(200).json({ success: true, message: "Cart cleared" });
  } catch (err: any) {
    console.error("❌ DELETE /cart:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't clear your cart. Please try again.",
      code: "CLEAR_CART_ERROR"
    });
  }
}