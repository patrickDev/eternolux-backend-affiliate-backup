// src/routes/affiliateRoutes.ts
import { Router } from "express";
import {
  getAffiliates,
  getAffiliateById,
  createAffiliate,
  updateAffiliate,
  deleteAffiliate,
  getAffiliateStats,
} from "../controllers/affiliateController";
import { requireInternalKey } from "../middleware/internalOnly";

const router = Router();

// Public
router.get("/",            getAffiliates);
router.get("/:id",         getAffiliateById);
router.get("/:id/stats",   getAffiliateStats);

// Protected
router.post("/",           requireInternalKey, createAffiliate);
router.patch("/:id",       requireInternalKey, updateAffiliate);
router.delete("/:id",      requireInternalKey, deleteAffiliate);

export default router;