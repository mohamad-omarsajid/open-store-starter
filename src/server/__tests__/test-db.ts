/**
 * In-memory Postgres for tests (PGlite, real Postgres compiled to WASM, with pg_trgm).
 * Runs the same numbered migrations as production, then seeds the demo data.
 */
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import * as schema from "@/db/schema";
import type { DB } from "@/db/types";
import { seedCatalog, seedDefaults, type SeedInput } from "@/db/seed";
import { products } from "@/data/seed";
import { audiences, baseCurrency, categories, currencies, stages, store } from "@/config/store";

export const seedInput: SeedInput = {
  products: products as unknown as SeedInput["products"],
  categories,
  audiences,
  stages,
  store,
  currencies,
  baseCurrency,
  country: "GB",
};

export async function createTestDb(opts: { seed?: boolean } = {}): Promise<{ db: DB; close: () => Promise<void> }> {
  const client = await PGlite.create({ extensions: { pg_trgm } });
  const db = drizzle(client, { schema }) as unknown as DB;
  await migrate(drizzle(client, { schema }), { migrationsFolder: path.resolve(__dirname, "../../db/migrations") });
  if (opts.seed !== false) {
    await seedDefaults(db, seedInput);
    await seedCatalog(db, seedInput);
  }
  return { db, close: () => client.close() };
}
