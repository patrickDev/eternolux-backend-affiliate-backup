// src/controllers/subscriberController.ts
import { Request, Response }         from "express";
import { eq }                        from "drizzle-orm";
import { getDb }                     from "../db/client";
import { subscribers }               from "../db/schema";
import { sendSubscriberConfirmation } from "../services/emailService";

// ═══════════════════════════════════════════════════════════════════════════
// POST /api/subscribe
// Public — no auth required.
// Body: { email: string, source?: string }
// ═══════════════════════════════════════════════════════════════════════════
export async function subscribe(req: Request, res: Response): Promise<void> {
  try {
    const raw    = String(req.body?.email ?? "").trim().toLowerCase();
    const source = String(req.body?.source ?? "homepage").trim();

    // Basic email format check
    if (!raw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
      res.status(400).json({ success: false, message: "Please provide a valid email address." });
      return;
    }

    const db  = getDb();
    const now = new Date().toISOString();

    // Check for existing subscriber
    const existing = await db.query.subscribers.findFirst({
      where: eq(subscribers.email, raw),
    });

    if (existing) {
      if (existing.status === "unsubscribed") {
        // Re-subscribe silently
        await db
          .update(subscribers)
          .set({ status: "active", source, confirmedAt: now, updatedAt: now })
          .where(eq(subscribers.email, raw));

        sendSubscriberConfirmation({ email: raw }).catch(err =>
          console.error("❌ Re-subscribe email error:", err.message)
        );

        res.status(200).json({ success: true, message: "Welcome back! You're on the list." });
        return;
      }

      // Already active — tell them without exposing whether the address exists
      res.status(200).json({ success: true, message: "You're already on the list!" });
      return;
    }

    // New subscriber
    await db.insert(subscribers).values({
      email:       raw,
      status:      "active",
      source,
      confirmedAt: now,
    });

    console.log(`📧 New subscriber: ${raw} (source: ${source})`);

    // Fire-and-forget confirmation email
    sendSubscriberConfirmation({ email: raw }).catch(err =>
      console.error("❌ Subscription email error:", err.message)
    );

    res.status(201).json({ success: true, message: "You're on the list! Check your inbox." });
  } catch (err: any) {
    console.error("❌ subscribe:", err.message);
    res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
}
