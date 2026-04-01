// src/routes/wishlistRoutes.ts
import { Router } from "express";
import { getWishlist, clearWishlist, toggleWishlistItem } from "../controllers/cartWishlistController";

const router = Router();

router.get("/",       getWishlist);         // GET  /api/wishlist
router.post("/toggle", toggleWishlistItem); // POST /api/wishlist/toggle
router.delete("/:productId", toggleWishlistItem); // DELETE /api/wishlist/:productId (reuses toggle logic)
router.delete("/", clearWishlist); // DELETE /api/wishlist — wipe entire wishlist  

export default router;