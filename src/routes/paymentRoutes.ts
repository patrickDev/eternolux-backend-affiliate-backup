// src/routes/paymentRoutes.ts
import { Router }                                          from "express";
import { createPaymentIntent, confirmPayment } from "../controllers/paymentController";

const router = Router();

// ── POST /api/payments/create-intent ─────────────────────────────────────────
// Requires Clerk Bearer token (clerkMiddleware validates it globally).
router.post("/create-intent", createPaymentIntent);

// ── POST /api/payments/confirm ────────────────────────────────────────────────
// Called after Stripe succeeds on the frontend — verifies server-side.
router.post("/confirm", confirmPayment);

export default router;
