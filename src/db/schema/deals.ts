// db/schema/deals.ts
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const deals = sqliteTable("deals", {
  dealId:    text("deal_id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  logo:      text("logo").notNull(),
  logoColor: text("logo_color").notNull().default("#1a1a1a"),
  off:       text("off").notNull(),
  retailer:  text("retailer").notNull(),
  cat:       text("cat").notNull(),
  desc:      text("desc").notNull(),
  code:      text("code"),
  url:       text("url").notNull().default("#"),
  hot:       integer("hot", { mode: "boolean" }).default(false),
  isActive:  integer("is_active", { mode: "boolean" }).default(true),
  sortOrder: integer("sort_order").default(0),
  createdAt: text("created_at").$defaultFn(() => new Date().toISOString()),
  updatedAt: text("updated_at").$defaultFn(() => new Date().toISOString()),
});

export type Deal    = typeof deals.$inferSelect;
export type NewDeal = typeof deals.$inferInsert;