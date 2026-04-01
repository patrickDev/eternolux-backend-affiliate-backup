import { Router } from "express";
import {
  getUserProfile,
  updateMe,
  getAddresses,
  addAddress,
  setDefaultAddress,
  deleteAddress,
  getAllUsers,
  getUserByClerkId,
} from "../controllers/userController";
import { requireInternalKey } from "../middleware/internalOnly";

const router = Router();

// ── /api/users/me ─────────────────────────────────────────────────────────────
router.get("/me",          getUserProfile);
router.patch("/me",        updateMe);

// ── /api/users/addresses ──────────────────────────────────────────────────────
router.get("/addresses",                    getAddresses);
router.post("/addresses",                   addAddress);
router.patch("/addresses/:id/default",      setDefaultAddress);
router.delete("/addresses/:id",             deleteAddress);

// ── /api/users  (admin) ───────────────────────────────────────────────────────
router.get("/",            requireInternalKey, getAllUsers);
router.get("/:clerkId",    requireInternalKey, getUserByClerkId);

export default router;
