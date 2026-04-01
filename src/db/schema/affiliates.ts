// db/schema/affiliates.ts
import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { idDefault } from "./_shared";

export const affiliates = sqliteTable("affiliates", {
  affiliateId: text("affiliate_id").primaryKey().notNull().default(idDefault),

  // Basic Info
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),

  // Branding
  logoUrl: text("logo_url"),
  brandColor: text("brand_color"),

  // Default Commission
  defaultCommissionRate: real("default_commission_rate"),
  defaultCommissionType: text("default_commission_type", {
    enum: ["percentage", "fixed"],
  }).default("percentage"),

  // API Credentials
  apiKey: text("api_key"),
  apiSecret: text("api_secret"),
  trackingTag: text("tracking_tag"),

  // Network Info
  baseUrl: text("base_url"),
  affiliateLinkPattern: text("affiliate_link_pattern"),

  // Features
  supportsPriceSync: integer("supports_price_sync", { mode: "boolean" }).default(false),
  supportsInventorySync: integer("supports_inventory_sync", { mode: "boolean" }).default(false),
  requiresDisclosure: integer("requires_disclosure", { mode: "boolean" }).default(true),

  // Disclosure
  disclosureText: text("disclosure_text"),

  // Network-specific settings
  settings: text("settings", { mode: "json" }).$type<{
    marketplace?: string;
    locale?: string;
    campaignUrl?: string;
    websiteId?: string;
    [key: string]: any;
  }>(),

  // Status
  isActive: integer("is_active", { mode: "boolean" }).default(true),

  // Analytics
  totalClicks: integer("total_clicks").notNull().default(0),
  totalConversions: integer("total_conversions").notNull().default(0),
  totalEarnings: real("total_earnings").notNull().default(0),

  // Contact
  supportEmail: text("support_email"),
  supportUrl: text("support_url"),

  // Timestamps
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export type Affiliate = typeof affiliates.$inferSelect;
export type NewAffiliate = typeof affiliates.$inferInsert;