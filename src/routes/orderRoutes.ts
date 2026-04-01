import { Router } from "express";
import {
  createOrder,
  getOrders,
  getOrderById,
  cancelOrder,
  updatePaymentStatus,
  getAllOrdersAdmin,
  updateOrderStatusAdmin,
} from "../controllers/orderController";
import { requireInternalKey } from "../middleware/internalOnly";

const router = Router();

// Admin routes (must come before /:id to avoid param capture)
router.get("/admin",               requireInternalKey, getAllOrdersAdmin);
router.patch("/admin/:id/status",  requireInternalKey, updateOrderStatusAdmin);

// User routes
router.post("/",                     createOrder);
router.get("/",                      getOrders);
router.get("/:id",                   getOrderById);
router.patch("/:id/cancel",          cancelOrder);
router.patch("/:id/payment-status",  requireInternalKey, updatePaymentStatus);

export default router;
