// src/routes/registerRoutes.ts
import { Router }    from "express";
import { syncUser }  from "@/controllers/registerController";

const router = Router();

// POST /api/register/sync
// Called by useSyncUser hook right after Clerk sign-up/sign-in.
// clerkMiddleware() (applied globally in index.ts) validates the Bearer token.
// authenticateUser is intentionally NOT used here — the user row may not
// exist in the DB yet, which is exactly what this endpoint creates.
router.post("/sync", syncUser);

export default router;