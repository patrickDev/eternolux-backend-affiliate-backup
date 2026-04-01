// src/controllers/registerController.ts
import { Request, Response } from "express";
import { getAuth }           from "@clerk/express";
import { getDb }             from "../db/client";
import { users }             from "../db/schema";
import { eq }                from "drizzle-orm";
import { sendWelcomeEmail }  from "../services/emailService";

// ── Helpers (mirrors webhookRoutes.ts) ────────────────────────────────────────
function primaryEmail(data: any): string {
  return data.email ?? "";
}

function primaryProvider(data: any): string | null {
  return data.authProvider ?? null;
}

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/register/sync
// Called by useSyncUser hook immediately after Clerk sign-up/sign-in.
// Race condition safety: webhook may have already created the row —
// onConflictDoUpdate handles that idempotently.
// ═════════════════════════════════════════════════════════════════════════════
export async function syncUser(req: Request, res: Response): Promise<void> {
  try {
    // ── 1. Verify Clerk JWT ────────────────────────────────────────────────────
    const { userId: clerkId } = getAuth(req);

    if (!clerkId) {
      res.status(401).json({ success: false, message: "Not authenticated" });
      return;
    }

    const database = getDb();

    // ── 2. Extract payload sent by useSyncUser hook ───────────────────────────
    const {
      email,
      firstName,
      lastName,
      imageUrl,
      username,
      authProvider,
    } = req.body;


    // ── 3. Upsert — same pattern as webhook's user.created handler ────────────
    await database
      .insert(users)
      .values({
        clerkId,
        email:        primaryEmail(req.body),
        firstName:    firstName    ?? null,
        lastName:     lastName     ?? null,
        imageUrl:     imageUrl     ?? null,
        username:     username     ?? null,
        authProvider: primaryProvider(req.body),
        banned:       false,
        lastSignInAt: new Date(),
        createdAt:    new Date(),
        updatedAt:    new Date(),
      })
      .onConflictDoUpdate({
        target: users.clerkId,
        // Row already exists (webhook beat us) — refresh Clerk-owned fields
        set: {
          email:        email      ?? null,
          firstName:    firstName  ?? null,
          lastName:     lastName   ?? null,
          imageUrl:     imageUrl   ?? null,
          username:     username   ?? null,
          authProvider: authProvider ?? null,
          updatedAt:    new Date(),
        },
      });

    // ── 4. Fetch the final row to return to the client ────────────────────────
    const user = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });

    const isNewRow = !user?.updatedAt ||
      (new Date().getTime() - new Date(user.updatedAt).getTime()) < 2000;

    console.log(
      isNewRow
        ? `✅ register/sync: created — ${email}`
        : `ℹ️  register/sync: already existed — ${email}`
    );

    // Send welcome email to brand-new accounts only
    if (isNewRow && email) {
      sendWelcomeEmail({ email, firstName: firstName ?? null, lastName: lastName ?? null })
        .catch(err => console.error("❌ Welcome email error:", err.message));
    }

    res.status(isNewRow ? 201 : 200).json({
      success: true,
      created: isNewRow,
      data:    user,
    });
  } catch (err) {
    console.error("❌ POST /api/register/sync:", err);
    res.status(500).json({ success: false, message: "Failed to sync user" });
  }
}
