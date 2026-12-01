import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import type { DB } from "./types";

export type { DB } from "./types";
export { rows } from "./types";

/**
 * One connection pool per server process. Credentials come only from the
 * server environment (DATABASE_URL); the browser never reaches the database.
 */
const globalForDb = globalThis as unknown as { __storeDb?: DB; __storePool?: Pool };

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL);
}

export function getDb(): DB {
  if (globalForDb.__storeDb) return globalForDb.__storeDb;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and run `npm run setup`.");
  }
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 20_000,
    // TLS follows the URL: Neon URLs carry ?sslmode=require.
  });
  globalForDb.__storePool = pool;
  globalForDb.__storeDb = drizzle(pool, { schema }) as unknown as DB;
  return globalForDb.__storeDb;
}
