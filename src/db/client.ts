// db/client.ts
import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

type DrizzleDb = ReturnType<typeof drizzle<typeof schema>>; // 👈 this was missing

let db: DrizzleDb | null = null;
let client: ReturnType<typeof createClient> | null = null;
export function initDb(env: { TURSO_DATABASE_URL: string; TURSO_AUTH_TOKEN: string }) {
  if (db) return db;

  client = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });
  db = drizzle(client, { schema });

  return db;
}

export function getDb(): DrizzleDb {
  if (!db) throw new Error("DB not initialized. Call initDb(env) first.");
  return db;
}

export function getClient(): ReturnType<typeof createClient> {
  if (!client) throw new Error("DB not initialized. Call initDb(env) first.");
  return client;
}