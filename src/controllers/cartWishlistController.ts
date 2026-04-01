// src/controllers/cartWishlistController.ts
import { Request, Response } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { getDb }                 from "../db/client";
import { savedCarts, users, wishlist } from "../db/schema";
import { eq, and }               from "drizzle-orm";

// ─── Helper: resolve internal userId from clerkId ─────────────────────────────
async function resolveUserId(clerkId: string): Promise<string | null> {
  const database = getDb();
  const user     = await database.query.users.findFirst({
    where: eq(users.clerkId, clerkId),
  });
  return user?.userId ?? null;
}

// ─── Helper: resolve or auto-create user (handles useSyncUser race) ───────────
async function ensureUserId(clerkId: string): Promise<string | null> {
  const existing = await resolveUserId(clerkId);
  if (existing) return existing;

  try {
    // Fetch user details from Clerk so we can create a minimal DB row
    const clerkUser = await clerkClient.users.getUser(clerkId);
    const email = clerkUser.emailAddresses
      .find(e => e.id === clerkUser.primaryEmailAddressId)?.emailAddress ?? "";

    const database = getDb();
    const [created] = await database
      .insert(users)
      .values({
        clerkId,
        email,
        firstName: clerkUser.firstName    ?? null,
        lastName:  clerkUser.lastName     ?? null,
        imageUrl:  clerkUser.imageUrl     ?? null,
        username:  clerkUser.username     ?? null,
        banned:    false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.clerkId,
        set: { updatedAt: new Date() },
      })
      .returning();

    console.log(`🆕 Auto-created user from wishlist toggle: ${email}`);
    return created.userId;
  } catch (err: any) {
    console.error("❌ ensureUserId: failed to auto-create user:", err.message);
    return null;
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// CART
// savedCarts: one JSON row per user, userId FK required on insert
// ═════════════════════════════════════════════════════════════════════════════

// GET /api/cart
export async function getCart(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();
    const row      = await database.query.savedCarts.findFirst({
      where: eq(savedCarts.clerkId, clerkId),
    });

    res.status(200).json({
      success: true,
      items:   row ? JSON.parse(row.items ?? "[]") : [],
    });
  } catch (err: any) {
    console.error("❌ getCart:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
}

// PUT /api/cart — upsert entire cart
export async function saveCart(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const { items } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ success: false, message: "items must be an array" });
      return;
    }

    // userId FK is required — resolve it first
    const userId = await resolveUserId(clerkId);
    if (!userId) {
      res.status(404).json({ success: false, message: "User not found — run /api/register/sync first" });
      return;
    }

    const database  = getDb();
    const itemsJson = JSON.stringify(items);
    const now       = new Date();

    await database
      .insert(savedCarts)
      .values({ userId, clerkId, items: itemsJson, updatedAt: now })
      .onConflictDoUpdate({
        target: savedCarts.clerkId,              // unique → conflict key
        set:    { items: itemsJson, updatedAt: now },
      });

    console.log(`🛒 Cart saved: ${clerkId} — ${items.length} items`);
    res.status(200).json({ success: true });
  } catch (err: any) {
    console.error("❌ saveCart:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
}

// DELETE /api/cart — wipe cart after order placed
export async function clearCart(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();

    // Update existing row to empty array — no userId needed for a simple update
    await database
      .update(savedCarts)
      .set({ items: "[]", updatedAt: new Date() })
      .where(eq(savedCarts.clerkId, clerkId));

    res.status(200).json({ success: true });
  } catch (err: any) {
    console.error("❌ clearCart:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// WISHLIST
// wishlist: normalized rows — one row per user+product, no JSON blob
// ═════════════════════════════════════════════════════════════════════════════

// GET /api/wishlist — all wishlist rows for signed-in user
export async function getWishlist(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();
    const items    = await database.query.wishlist.findMany({
      where: eq(wishlist.clerkId, clerkId),
    });

    res.status(200).json({ success: true, items });
  } catch (err: any) {
    console.error("❌ getWishlist:", err.message);
    res.status(500).json({
      success: false,
      message: "We're having trouble loading your wishlist. Please try again in a moment.",
      code: "WISHLIST_ERROR"
    });
  }
}

// POST /api/wishlist/toggle — insert row if missing, delete row if exists
export async function toggleWishlistItem(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const productId = String(req.body.productId ?? "");
    if (!productId) {
      res.status(400).json({ success: false, message: "productId is required" });
      return;
    }

    const database = getDb();

    // Check if this product is already wishlisted by this user
    const existing = await database.query.wishlist.findFirst({
      where: and(
        eq(wishlist.clerkId,   clerkId),
        eq(wishlist.productId, productId)
      ),
    });

    if (existing) {
      // ── Remove ──────────────────────────────────────────────────────────
      await database
        .delete(wishlist)
        .where(eq(wishlist.wishlistItemId, existing.wishlistItemId));

      console.log(`💔 Wishlist remove: ${clerkId} → ${productId}`);
      res.status(200).json({ success: true, action: "removed", productId });
    } else {
      // ── Add — requires userId FK (auto-create if useSyncUser hasn't run yet) ─
      const userId = await ensureUserId(clerkId);
      if (!userId) {
        res.status(503).json({
          success: false,
          message: "We're setting up your account. Please refresh the page and try again.",
          code: "USER_NOT_SYNCED"
        });
        return;
      }

      const [newItem] = await database
        .insert(wishlist)
        .values({ userId, clerkId, productId, updatedAt: new Date() })
        .returning();

      console.log(`❤️  Wishlist add: ${clerkId} → ${productId}`);
      res.status(201).json({ success: true, action: "added", item: newItem });
    }
  } catch (err: any) {
    console.error("❌ toggleWishlistItem:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't update your wishlist. Please try again.",
      code: "TOGGLE_WISHLIST_ERROR"
    });
  }
}

// DELETE /api/wishlist/:productId — explicit remove (for UI delete buttons)
export async function removeWishlistItem(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const productId = String(req.params.productId ?? "");
    const database  = getDb();

    await database
      .delete(wishlist)
      .where(and(
        eq(wishlist.clerkId,   clerkId),
        eq(wishlist.productId, productId)
      ));

    res.status(200).json({ success: true, action: "removed", productId });
  } catch (err: any) {
    console.error("❌ removeWishlistItem:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't remove this item. Please try again.",
      code: "REMOVE_WISHLIST_ERROR"
    });
  }
}

// DELETE /api/wishlist — clear entire wishlist
export async function clearWishlist(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();
    await database.delete(wishlist).where(eq(wishlist.clerkId, clerkId));

    res.status(200).json({ success: true });
  } catch (err: any) {
    console.error("❌ clearWishlist:", err.message);
    res.status(500).json({
      success: false,
      message: "We couldn't clear your wishlist. Please try again.",
      code: "CLEAR_WISHLIST_ERROR"
    });
  }
}