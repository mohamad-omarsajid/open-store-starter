import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/**
 * Any Drizzle Postgres database or transaction built on our schema
 * (node-postgres in the app, PGlite in tests). Business logic takes this,
 * so it can run inside a transaction or in a test without Next.js.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Rows from `db.execute(sql...)` across drivers. */
/** rows() for a query that hasn't finished yet: lets several queries run at once in Promise.all. */
export async function rowsOf<T>(pending: Promise<unknown>): Promise<T[]> {
  return rows<T>(await pending);
}

export function rows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return ((result as { rows?: T[] })?.rows ?? []) as T[];
}
