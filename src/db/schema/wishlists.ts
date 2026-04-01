// db/schema/wishlist.ts
import { sqliteTable, text, integer, index, unique } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { users }    from "./users";
import { products } from "./products";
import { idDefault } from "./_shared";

export const wishlist = sqliteTable(
  "wishlist",
  {
    wishlistItemId: text("wishlist_item_id")
      .primaryKey()
      .notNull()
      .default(idDefault),

    // Internal FK — source of truth
    userId: text("user_id")
      .notNull()
      .references(() => users.userId, { onDelete: "cascade" }),

    // Clerk ID — allows direct API lookups without joining users table
    clerkId: text("clerk_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),

    productId: text("product_id")
      .notNull()
      .references(() => products.productId, { onDelete: "cascade" }),

    // Timestamps
    addedAt:   text("added_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" }),
  },
  (t) => ({
    userIdx:    index("wishlist_user_idx").on(t.userId),
    clerkIdx:   index("wishlist_clerk_idx").on(t.clerkId),
    productIdx: index("wishlist_product_idx").on(t.productId),
    // Upgraded from index to unique constraint — enforces no duplicates at DB level
    userProductUnique: unique("wishlist_user_product_unique").on(t.userId, t.productId),
  })
);

// Export types
export type WishlistItem    = typeof wishlist.$inferSelect;
export type NewWishlistItem = typeof wishlist.$inferInsert;
