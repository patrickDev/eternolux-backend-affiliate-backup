// src/routes/blogRoutes.ts
import { Router } from "express";
import {
  getPosts,
  getPostBySlug,
  getAllPosts,
  createPost,
  updatePost,
  deletePost,
} from "../controllers/blogController";
import { requireInternalKey } from "../middleware/internalOnly";

const router = Router();

// Public
router.get("/posts",            getPosts);
router.get("/posts/:slug",      getPostBySlug);

// Protected
router.get("/admin/posts",      requireInternalKey, getAllPosts);
router.post("/admin/posts",     requireInternalKey, createPost);
router.patch("/admin/posts/:id", requireInternalKey, updatePost);
router.delete("/admin/posts/:id", requireInternalKey, deletePost);

export default router;