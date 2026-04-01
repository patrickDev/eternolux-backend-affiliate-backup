// src/db/schema/savedCarts.ts
import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { users } from "./users";

export const savedCarts = sqliteTable(
  "saved_carts",
  {
    cartId: text("cart_id").primaryKey().$defaultFn(() => crypto.randomUUID()),

    // ── FK → users ────────────────────────────────────────────────────────
    userId:  text("user_id")
      .notNull()
      .unique()                                         // one cart per user
      .references(() => users.userId, { onDelete: "cascade" }),

    // clerkId kept for direct API lookups without a JOIN
    clerkId: text("clerk_id")
      .notNull()
      .unique()
      .references(() => users.clerkId, { onDelete: "cascade" }),

    // ── Cart data ─────────────────────────────────────────────────────────
    items: text("items").notNull().default("[]"),       // JSON: CartItem[]

    // ── Timestamps ────────────────────────────────────────────────────────
    updatedAt: integer("updated_at", { mode: "timestamp" }),
  },
  (t) => ({
    userIdx:  index("saved_carts_user_idx").on(t.userId),
    clerkIdx: index("saved_carts_clerk_idx").on(t.clerkId),
  })
);

// ─── Types ────────────────────────────────────────────────────────────────────
export type SavedCart    = typeof savedCarts.$inferSelect;
export type NewSavedCart = typeof savedCarts.$inferInsert;