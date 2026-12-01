import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/**
 * Any Drizzle Postgres database or transaction built on our schema
 * (node-postgres in the app, PGlite in tests). Business logic takes this,
 * so it can run inside a transaction or in a test without Next.js.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Rows from `db.execute(sql...)` across drivers. */
export function rows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return ((result as { rows?: T[] })?.rows ?? []) as T[];
}
