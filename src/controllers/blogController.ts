// src/controllers/blogController.ts
import { Request, Response }             from "express";
import { getDb }                         from "../db/client";
import { blogPosts, blogCategories }     from "../db/schema";
import { eq, desc, and, like, or, sql }  from "drizzle-orm";
import type { NewBlogPostRecord }        from "../db/schema/blog";
import type {
  PostQuery,
  CreatePostBody,
  UpdatePostBody,
} from "../types/blog.types";

// ── GET /blog/posts (public) ──────────────────────────────────────────────────

export async function getPosts(req: Request<{}, {}, {}, PostQuery>, res: Response) {
  try {
    const {
      category,
      search,
      limit = "12",
      page  = "1",
    } = req.query;

    const pageNum  = Math.max(1, Number(page));
    const limitNum = Math.min(50, Math.max(1, Number(limit)));
    const offset   = (pageNum - 1) * limitNum;

    const conditions = [eq(blogPosts.status, "published")];

    if (category) conditions.push(eq(blogPosts.category, category));

    if (search) {
      conditions.push(
        or(
          like(blogPosts.title,   `%${search}%`),
          like(blogPosts.excerpt, `%${search}%`),
        )!
      );
    }

    const where = and(...conditions);

    const [posts, [{ count }]] = await Promise.all([
      getDb()
        .select()
        .from(blogPosts)
        .where(where)
        .orderBy(desc(blogPosts.publishedAt))
        .limit(limitNum)
        .offset(offset),
      getDb()
        .select({ count: sql<number>`count(*)` })
        .from(blogPosts)
        .where(where),
    ]);

    res.json({
      posts,
      total:      count,
      page:       pageNum,
      limit:      limitNum,
      totalPages: Math.ceil(count / limitNum),
    });
  } catch (error) {
    console.error("[GET /blog/posts]", error);
    res.status(500).json({ error: "Failed to fetch posts" });
  }
}

// ── GET /blog/posts/:slug (public) ────────────────────────────────────────────

export async function getPostBySlug(req: Request<{ slug: string }>, res: Response) {
  try {
    const { slug } = req.params;

    const [post] = await getDb()
      .select()
      .from(blogPosts)
      .where(and(
        eq(blogPosts.slug,   slug),
        eq(blogPosts.status, "published"),
      ))
      .limit(1);

    if (!post) return res.status(404).json({ error: "Post not found" });

    // Increment views fire-and-forget
    getDb()
      .update(blogPosts)
      .set({ views: sql`${blogPosts.views} + 1` })
      .where(eq(blogPosts.postId, post.postId))
      .catch((err) => console.error("[view increment]", err));

    res.json(post);
  } catch (error) {
    console.error("[GET /blog/posts/:slug]", error);
    res.status(500).json({ error: "Failed to fetch post" });
  }
}

// ── GET /blog/admin/posts (admin) ─────────────────────────────────────────────

export async function getAllPosts(_req: Request, res: Response) {
  try {
    const posts = await getDb()
      .select()
      .from(blogPosts)
      .orderBy(desc(blogPosts.createdAt));

    res.json(posts);
  } catch (error) {
    console.error("[GET /blog/admin/posts]", error);
    res.status(500).json({ error: "Failed to fetch posts" });
  }
}

// ── POST /blog/admin/posts (admin) ────────────────────────────────────────────

export async function createPost(
  req: Request<{}, {}, CreatePostBody>,
  res: Response,
) {
  try {
    const {
      title, slug, excerpt, content, category,
      featuredImage, readTime, badge, author,
      metaTitle, metaDescription, keywords,
      status = "draft", featured = false,
      linkedProducts,
      comparisonLinks,
    } = req.body;

    if (!title || !slug || !excerpt || !content || !category || !featuredImage || !readTime) {
      return res.status(400).json({
        error: "title, slug, excerpt, content, category, featuredImage and readTime are required",
      });
    }

    const [cat] = await getDb()
      .select()
      .from(blogCategories)
      .where(eq(blogCategories.slug, category))
      .limit(1);

    if (!cat) {
      return res.status(400).json({ error: `Category "${category}" does not exist` });
    }

    const values: NewBlogPostRecord = {
      title,
      slug,
      excerpt,
      content,
      category,
      featuredImage,
      readTime:        Number(readTime),
      badge:           badge           ?? null,
      author:          author          || "EternoLux Editorial",
      metaTitle:       metaTitle       ?? null,
      metaDescription: metaDescription ?? null,
      keywords:        keywords        ?? null,
      status,
      featured,
      linkedProducts:   Array.isArray(linkedProducts)   ? linkedProducts   : [],
      comparisonLinks:  Array.isArray(comparisonLinks)  ? comparisonLinks  : [],
      publishedAt:      status === "published" ? new Date().toISOString() : null,
    };

    const [created] = await getDb()
      .insert(blogPosts)
      .values(values)
      .returning();

    await getDb()
      .update(blogCategories)
      .set({ count: sql`${blogCategories.count} + 1` })
      .where(eq(blogCategories.slug, category));

    res.status(201).json(created);
  } catch (error: unknown) {
    console.error("[POST /blog/admin/posts]", error);
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      return res.status(409).json({ error: "A post with this slug already exists" });
    }
    res.status(500).json({ error: "Failed to create post" });
  }
}

// ── PATCH /blog/admin/posts/:id (admin) ───────────────────────────────────────

export async function updatePost(
  req: Request<{ id: string }, {}, UpdatePostBody>,
  res: Response,
) {
  try {
    const { id } = req.params;
    const {
      title, slug, excerpt, content, category,
      featuredImage, readTime, badge, author,
      metaTitle, metaDescription, keywords,
      status, featured, publishedAt,
      linkedProducts,
      comparisonLinks,
    } = req.body;

    const patch: Partial<NewBlogPostRecord> = { updatedAt: new Date().toISOString() };

    if (title           !== undefined) patch.title           = title;
    if (slug            !== undefined) patch.slug            = slug;
    if (excerpt         !== undefined) patch.excerpt         = excerpt;
    if (content         !== undefined) patch.content         = content;
    if (featuredImage   !== undefined) patch.featuredImage   = featuredImage;
    if (readTime        !== undefined) patch.readTime        = Number(readTime);
    if (badge           !== undefined) patch.badge           = badge;
    if (author          !== undefined) patch.author          = author;
    if (metaTitle       !== undefined) patch.metaTitle       = metaTitle;
    if (metaDescription !== undefined) patch.metaDescription = metaDescription;
    if (keywords        !== undefined) patch.keywords        = keywords;
    if (featured        !== undefined) patch.featured        = featured;
    if (Array.isArray(linkedProducts))  patch.linkedProducts  = linkedProducts;
    if (Array.isArray(comparisonLinks)) patch.comparisonLinks = comparisonLinks;

    if (category !== undefined) {
      const [cat] = await getDb()
        .select()
        .from(blogCategories)
        .where(eq(blogCategories.slug, category))
        .limit(1);

      if (!cat) {
        return res.status(400).json({ error: `Category "${category}" does not exist` });
      }
      patch.category = category;
    }

    if (status !== undefined) {
      patch.status = status;
      if (status === "published" && !publishedAt) {
        patch.publishedAt = new Date().toISOString();
      }
    }

    if (publishedAt !== undefined) patch.publishedAt = publishedAt;

    const [updated] = await getDb()
      .update(blogPosts)
      .set(patch)
      .where(eq(blogPosts.postId, id))
      .returning();

    if (!updated) return res.status(404).json({ error: "Post not found" });

    res.json(updated);
  } catch (error: unknown) {
    console.error("[PATCH /blog/admin/posts/:id]", error);
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      return res.status(409).json({ error: "A post with this slug already exists" });
    }
    res.status(500).json({ error: "Failed to update post" });
  }
}

// ── DELETE /blog/admin/posts/:id (admin) ──────────────────────────────────────

export async function deletePost(req: Request<{ id: string }>, res: Response) {
  try {
    const { id } = req.params;

    const [deleted] = await getDb()
      .delete(blogPosts)
      .where(eq(blogPosts.postId, id))
      .returning();

    if (!deleted) return res.status(404).json({ error: "Post not found" });

    await getDb()
      .update(blogCategories)
      .set({
        count: sql`(
          SELECT count(*) FROM blog_posts
          WHERE category = ${deleted.category}
          AND status = 'published'
        )`,
      })
      .where(eq(blogCategories.slug, deleted.category));

    res.json({ success: true, postId: deleted.postId });
  } catch (error) {
    console.error("[DELETE /blog/admin/posts/:id]", error);
    res.status(500).json({ error: "Failed to delete post" });
  }
}