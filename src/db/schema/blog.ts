// db/schema/blog.ts
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const blogCategories = sqliteTable("blog_categories", {
  categoryId:  text("category_id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name:        text("name").notNull().unique(),
  slug:        text("slug").notNull().unique(),
  description: text("description"),
  color:       text("color").default("#C41230"),
  count:       integer("count").notNull().default(0),
});

export const blogPosts = sqliteTable("blog_posts", {
  postId: text("post_id").primaryKey().$defaultFn(() => crypto.randomUUID()),

  // Content
  title:         text("title").notNull(),
  slug:          text("slug").notNull().unique(),
  excerpt:       text("excerpt").notNull(),
  content:       text("content").notNull(),

  // Metadata
  category: text("category")
    .notNull()
    .references(() => blogCategories.slug, {
      onDelete: "restrict",
      onUpdate: "cascade",
    }),
  badge:         text("badge"),
  featuredImage: text("featured_image").notNull(),
  author:        text("author").notNull().default("EternoLux Editorial"),
  readTime:      integer("read_time").notNull(),

  // SEO
  metaTitle:       text("meta_title"),
  metaDescription: text("meta_description"),
  keywords:        text("keywords"),

  // Status
  status:   text("status").notNull().default("draft"),
  featured: integer("featured", { mode: "boolean" }).default(false),

  // Analytics
  views: integer("views").notNull().default(0),
  likes: integer("likes").notNull().default(0),

   // ── Affiliate Product Embedding ───────────────────────────────
  // Array of affiliateProductIds to show as product cards in the article
  linkedProducts: text("linked_products", { mode: "json" })
    .$type<string[]>()
    .default([]),

  // ── Comparison Links ──────────────────────────────────────────
  // Custom affiliate links with name, URL and price shown in a comparison table
  comparisonLinks: text("comparison_links", { mode: "json" })
    .$type<{ name: string; url: string; price: string; image?: string }[]>()
    .default([]),
    

  // Timestamps
  publishedAt: text("published_at"),
  createdAt:   text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
  updatedAt:   text("updated_at").notNull().$defaultFn(() => new Date().toISOString()),
});

export type BlogCategoryRecord    = typeof blogCategories.$inferSelect;
export type NewBlogCategoryRecord = typeof blogCategories.$inferInsert;
export type BlogPostRecord        = typeof blogPosts.$inferSelect;
export type NewBlogPostRecord     = typeof blogPosts.$inferInsert;