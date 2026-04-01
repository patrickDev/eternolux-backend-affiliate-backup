// src/db/schema/subscribers.ts
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { idDefault } from "./_shared";

export const subscribers = sqliteTable("subscribers", {
  subscriberId: text("subscriber_id").primaryKey().notNull().default(idDefault),
  email:        text("email").notNull().unique(),
  status:       text("status", { enum: ["active", "unsubscribed"] }).notNull().default("active"),
  source:       text("source").default("homepage"),          // where they signed up
  confirmedAt:  text("confirmed_at"),                        // set when confirmation email is sent
  createdAt:    text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt:    text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export type Subscriber    = typeof subscribers.$inferSelect;
export type NewSubscriber = typeof subscribers.$inferInsert;
