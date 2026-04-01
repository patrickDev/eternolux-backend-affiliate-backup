// src/routes/cartRoutes.ts
import { Router } from "express";
import {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
} from "../controllers/cartController";

const router = Router();

router.get("/",                getCart);         // GET    /api/cart
router.post("/",               addToCart);        // POST   /api/cart
router.patch("/:productId",    updateCartItem);   // PATCH  /api/cart/:productId
router.delete("/:productId",   removeFromCart);   // DELETE /api/cart/:productId
router.delete("/",             clearCart);        // DELETE /api/cart

export default router;