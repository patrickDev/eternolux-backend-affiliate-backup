// db/schema/affiliateProducts.ts
import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { products } from "./products";
import { affiliates } from "./affiliates";
import { idDefault } from "./_shared";

export const affiliateProducts = sqliteTable("affiliate_products", {
  affiliateProductId: text("affiliate_product_id").primaryKey().notNull().default(idDefault),

  // Foreign Keys
  productId: text("product_id")
    .notNull()
    .references(() => products.productId, { onDelete: "cascade" }),
  affiliateId: text("affiliate_id")
    .notNull()
    .references(() => affiliates.affiliateId, { onDelete: "cascade" }),

  // Network-specific Product ID (ASIN for Amazon, etc.)
  networkProductId: text("network_product_id"),

  // Affiliate Link
  affiliateLink: text("affiliate_link").notNull(),

  // Pricing
  affiliatePrice: real("affiliate_price"),
  currency: text("currency").default("USD"),

  // Commission Info
  commissionRate: real("commission_rate"),
  commissionAmount: real("commission_amount"),

  // Stock/Availability
  inStock: integer("in_stock", { mode: "boolean" }).default(true),
  stockQuantity: integer("stock_quantity"),

  // Network-specific metadata
  metadata: text("metadata", { mode: "json" }).$type<{
    asin?: string;
    primeEligible?: boolean;
    campaignId?: string;
    irclickid?: string;
    advertiserId?: string;
    websiteId?: string;
    merchantId?: string;
    [key: string]: any;
  }>(),

  // Status
  isActive: integer("is_active", { mode: "boolean" }).default(true),

  // Performance Tracking
  clicks: integer("clicks").notNull().default(0),
  conversions: integer("conversions").notNull().default(0),
  earnings: real("earnings").notNull().default(0),

  // Price Sync
  lastSynced: text("last_synced"),
  syncStatus: text("sync_status", {
    enum: ["success", "failed", "pending", "never"],
  }).default("never"),
  syncError: text("sync_error"),

  // Priority
  priority: integer("priority").default(0),

  // Timestamps
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export type AffiliateProduct = typeof affiliateProducts.$inferSelect;
export type NewAffiliateProduct = typeof affiliateProducts.$inferInsert;