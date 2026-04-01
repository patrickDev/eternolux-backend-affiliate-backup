// src/db/schema/users.ts
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  // ── Primary key ───────────────────────────────────────────────────────────
  userId:       text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),

  // ── Clerk link ────────────────────────────────────────────────────────────
  clerkId:      text("clerk_id").notNull().unique(),

  // ── Synced from Clerk (webhook) ───────────────────────────────────────────
  email:        text("email").notNull(),
  firstName:    text("first_name"),
  lastName:     text("last_name"),
  imageUrl:     text("image_url"),
  username:     text("username"),
  lastSignInAt: integer("last_sign_in_at", { mode: "timestamp" }),
  banned:       integer("banned",          { mode: "boolean" }).default(false),
  authProvider: text("auth_provider"),     // "oauth_google" | "email_code" | etc.

  // ── Stored in your backend ────────────────────────────────────────────────
  phone:     text("phone"),
  address:   text("address"),             // primary shipping address (flat fields)
  city:      text("city"),
  state:     text("state"),
  zip:       text("zip"),
  addresses: text("addresses"),           // JSON: SavedAddress[]

  // ── Timestamps ────────────────────────────────────────────────────────────
  createdAt: integer("created_at", { mode: "timestamp" }),
  updatedAt: integer("updated_at", { mode: "timestamp" }),
});

// ─── Types ────────────────────────────────────────────────────────────────────
export type User    = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
