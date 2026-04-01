// src/routes/subscriberRoutes.ts
import { Router }    from "express";
import { subscribe } from "../controllers/subscriberController";

const router = Router();

// POST /api/subscribe — public
router.post("/", subscribe);

export default router;
