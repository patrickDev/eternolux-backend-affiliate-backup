// src/routes/dealRoutes.ts
import { Router } from "express";
import {
  getDeals,
  getAllDeals,
  createDeal,
  updateDeal,
  deleteDeal,
} from "../controllers/dealController";
import { requireInternalKey } from "../middleware/internalOnly";

const router = Router();

// Public
router.get("/",         getDeals);

// Admin
router.get("/all",      requireInternalKey, getAllDeals);
router.post("/",        requireInternalKey, createDeal);
router.patch("/:id",    requireInternalKey, updateDeal);
router.delete("/:id",   requireInternalKey, deleteDeal);

export default router;