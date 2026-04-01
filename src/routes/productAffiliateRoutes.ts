// src/routes/productAffiliateRoutes.ts
import { Router } from "express";
import {
  getProductAffiliates,
  getProductAffiliateById,
  createProductAffiliate,
  updateProductAffiliate,
  deleteProductAffiliate,
  trackClick,
  getBestPrice,
} from "../controllers/productAffiliateController";
import { requireInternalKey } from "../middleware/internalOnly";

const router = Router();

// ═══════════════════════════════════════════════════════════════
// PUBLIC ROUTES
// ═══════════════════════════════════════════════════════════════

// GET /api/product-affiliates - List product affiliates
// Query params: ?productId=xxx&affiliateId=yyy&active=true
router.get("/", getProductAffiliates);

// GET /api/product-affiliates/:id - Get single product affiliate
router.get("/:id", getProductAffiliateById);

// POST /api/product-affiliates/:id/click - Track click (public for redirects)
router.post("/:id/click", trackClick);

// ═══════════════════════════════════════════════════════════════
// PROTECTED ROUTES (require auth)
// ═══════════════════════════════════════════════════════════════

// POST /api/product-affiliates - Create product affiliate link
router.post("/", requireInternalKey, createProductAffiliate);

// PATCH /api/product-affiliates/:id - Update product affiliate
router.patch("/:id", requireInternalKey, updateProductAffiliate);

// DELETE /api/product-affiliates/:id - Delete product affiliate
router.delete("/:id", requireInternalKey, deleteProductAffiliate);

export default router;