// src/routes/wishlistRoutes.ts
import { Router } from "express";
import {
  getWishlist,
  toggleWishlistItem,
  removeWishlistItem,
  clearWishlist,
} from "../controllers/cartWishlistController";

const router = Router();

router.get("/",              getWishlist);          // GET    /api/wishlist
router.post("/toggle",       toggleWishlistItem);   // POST   /api/wishlist/toggle
router.delete("/:productId", removeWishlistItem);   // DELETE /api/wishlist/:productId
router.delete("/",           clearWishlist);        // DELETE /api/wishlist

export default router;