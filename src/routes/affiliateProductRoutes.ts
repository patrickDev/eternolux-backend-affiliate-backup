// src/routes/affiliateProductRoutes.ts
import { Router } from "express";
import {
  getAffiliateProducts,
  getAffiliateProductById,
  getAffiliateProductsByIds,
  createAffiliateProduct,
  updateAffiliateProduct,
  deleteAffiliateProduct,
  trackClick,
} from "../controllers/affiliateProductController";
import { requireInternalKey } from "../middleware/internalOnly";

const router = Router();

// ── Public ────────────────────────────────────────────────────
// GET  /api/affiliate-products          - list all (joined with product + affiliate)
// GET  /api/affiliate-products/:id      - single product
// POST /api/affiliate-products/by-ids   - fetch multiple by ID array (for blog article page)
// POST /api/affiliate-products/:id/click - track a click

router.get("/",              getAffiliateProducts);
router.get("/:id",           getAffiliateProductById);
router.post("/by-ids",       getAffiliateProductsByIds);
router.post("/:id/click",    trackClick);

// ── Protected ─────────────────────────────────────────────────
// POST   /api/affiliate-products        - create
// PATCH  /api/affiliate-products/:id    - update
// DELETE /api/affiliate-products/:id    - delete

router.post("/",             requireInternalKey, createAffiliateProduct);
router.patch("/:id",         requireInternalKey, updateAffiliateProduct);
router.delete("/:id",        requireInternalKey, deleteAffiliateProduct);

export default router;