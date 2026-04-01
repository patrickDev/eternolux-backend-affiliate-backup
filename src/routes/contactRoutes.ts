// src/routes/contactRoutes.ts
import { Router }       from "express";
import { submitContact } from "../controllers/contactController";

const router = Router();

// POST /api/contact — public
router.post("/", submitContact);

export default router;
