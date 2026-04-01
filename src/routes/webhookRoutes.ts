// src/routes/webhookRoutes.ts
import { Router, Request, Response } from "express";
import { Webhook } from "svix";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { eq } from "drizzle-orm";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────
function primaryEmail(d: any): string {
  const primary = d.email_addresses?.find(
    (e: any) => e.id === d.primary_email_address_id
  );
  return primary?.email_address ?? d.email_addresses?.[0]?.email_address ?? "";
}

function primaryProvider(d: any): string | null {
  const ext = d.external_accounts?.[0];
  if (ext) return ext.provider;
  return d.email_addresses?.[0]?.verification?.strategy ?? null;
}

// ── POST /webhooks/clerk ──────────────────────────────────────────────────────
router.post("/clerk", async (req: Request, res: Response) => {

  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;
  if (!WEBHOOK_SECRET) {
    console.error("❌ CLERK_WEBHOOK_SECRET is not set");
    return res.status(500).json({ error: "Webhook secret not configured" });
  }

  // Verify Svix signature — req.body must be raw Buffer (set in index.ts)
  const wh = new Webhook(WEBHOOK_SECRET);
  let event: any;

  try {
    event = wh.verify(req.body, {
      "svix-id":        req.headers["svix-id"]        as string,
      "svix-timestamp": req.headers["svix-timestamp"] as string,
      "svix-signature": req.headers["svix-signature"] as string,
    });
  } catch (err) {
    console.warn("⚠️ Invalid Clerk webhook signature:", err);
    return res.status(400).json({ error: "Invalid webhook signature" });
  }

  const database = getDb();
  const { type, data } = event;

  console.log(`📨 Clerk webhook: ${type} — ${data?.id ?? data?.user_id ?? "n/a"}`);

  // ── user.created ────────────────────────────────────────────────────────────
  // onConflictDoUpdate instead of onConflictDoNothing — if Clerk retries the
  // webhook (network blip etc.) we just touch updatedAt instead of silently
  // dropping the row. Idempotent and safe.
  if (type === "user.created") {
    try {
      await database
        .insert(users)
        .values({
          clerkId:      data.id,
          email:        primaryEmail(data),
          firstName:    data.first_name    ?? null,
          lastName:     data.last_name     ?? null,
          imageUrl:     data.image_url     ?? null,
          username:     data.username      ?? null,
          authProvider: primaryProvider(data),
          banned:       data.banned        ?? false,
          lastSignInAt: data.last_sign_in_at ? new Date(data.last_sign_in_at) : null,
          createdAt:    new Date(data.created_at),
          updatedAt:    new Date(),
        })
        .onConflictDoUpdate({
          target: users.clerkId,
          set:    { updatedAt: new Date() },  // already exists — just touch timestamp
        });

      console.log(`✅ user.created synced: ${primaryEmail(data)}`);
    } catch (dbError) {
      // Return 200 anyway — stops Clerk from retrying for 3 days.
      // Fix the underlying DB error manually.
      console.error(`❌ user.created failed for ${data.id}:`, dbError);
    }
  }

  // ── user.updated ────────────────────────────────────────────────────────────
  // Fires when name, email, avatar, etc. changes in Clerk.
  if (type === "user.updated") {
    try {
      await database
        .update(users)
        .set({
          email:        primaryEmail(data),
          firstName:    data.first_name ?? null,
          lastName:     data.last_name  ?? null,
          imageUrl:     data.image_url  ?? null,
          username:     data.username   ?? null,
          banned:       data.banned     ?? false,
          lastSignInAt: data.last_sign_in_at ? new Date(data.last_sign_in_at) : null,
          updatedAt:    new Date(),
        })
        .where(eq(users.clerkId, data.id));

      console.log(`✅ user.updated synced: ${data.id}`);
    } catch (dbError) {
      console.error(`❌ user.updated failed for ${data.id}:`, dbError);
    }
  }

  // ── session.created ─────────────────────────────────────────────────────────
  // Fires on every sign-in. Keeps lastSignInAt fresh for analytics / "last active".
  if (type === "session.created") {
    try {
      await database
        .update(users)
        .set({ lastSignInAt: new Date() })
        .where(eq(users.clerkId, data.user_id));

      console.log(`✅ session.created — lastSignInAt updated: ${data.user_id}`);
    } catch (dbError) {
      console.error(`❌ session.created failed for ${data.user_id}:`, dbError);
    }
  }

  // ── user.deleted ─────────────────────────────────────────────────────────────
  // Hard delete by default. If you need to preserve order history, change this
  // to a soft delete: set({ deletedAt: new Date() }) instead.
  if (type === "user.deleted") {
    try {
      await database
        .delete(users)
        .where(eq(users.clerkId, data.id));

      console.log(`✅ user.deleted removed: ${data.id}`);
    } catch (dbError) {
      console.error(`❌ user.deleted failed for ${data.id}:`, dbError);
    }
  }

  // Always 200 — tells Clerk the event was received.
  // Non-200 causes Clerk to retry for up to 3 days.
  return res.status(200).json({ received: true });
});

export default router;