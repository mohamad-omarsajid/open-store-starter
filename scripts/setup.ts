/**
 * npm run setup
 *
 * 1. Applies the numbered SQL migrations in src/db/migrations (safe to run again).
 * 2. Saves store defaults (settings, payment methods, shipping, tax, sample coupons).
 * 3. Loads the sample catalogue from src/data/seed.ts into an empty catalogue.
 * 4. Creates the admin account for ADMIN_EMAIL (it signs in with Google only).
 *
 * Flags: --no-sample   skip the sample catalogue
 *        --migrate-only only apply migrations (used by `npm run db:migrate`)
 */
import { randomUUID } from "node:crypto";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import type { DB } from "../src/db/types";
import { isCatalogEmpty, refreshSearchTerms, seedCatalog, seedDefaults, type SeedInput } from "../src/db/seed";
import { products } from "../src/data/seed";
import { audiences, baseCurrency, categories, currencies, stages, store } from "../src/config/store";

loadEnvConfig(process.cwd());

const args = new Set(process.argv.slice(2));
const ok = (m: string) => console.log(`  ✓ ${m}`);
const warn = (m: string) => console.log(`  ! ${m}`);

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is missing. Copy .env.example to .env.local and paste your Neon connection string.");
    process.exit(1);
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema }) as unknown as DB;
  try {
    console.log("Applying migrations...");
    await migrate(drizzle(pool, { schema }), { migrationsFolder: path.resolve(process.cwd(), "src/db/migrations") });
    ok("database tables are up to date");
    if (args.has("--migrate-only")) return;

    const input: SeedInput = {
      products: products as unknown as SeedInput["products"],
      categories,
      audiences,
      stages,
      store,
      currencies,
      baseCurrency,
      country: process.env.STORE_COUNTRY ?? "GB",
    };
    await seedDefaults(db, input);
    ok("store settings, shipping, tax, payment methods and sample coupons");

    if (args.has("--no-sample")) warn("skipped sample catalogue (--no-sample)");
    else if (await isCatalogEmpty(db)) {
      await seedCatalog(db, input);
      ok(`sample catalogue: ${products.length} products`);
    } else {
      await refreshSearchTerms(db);
      ok("catalogue already has products; left as is");
    }

    const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    if (!admin) warn("ADMIN_EMAIL is not set: no admin account was created");
    else {
      await db.execute(sql`
        insert into "user" (id, name, email, email_verified, role)
        values (${randomUUID()}, 'Store admin', ${admin}, true, 'admin')
        on conflict (email) do update set role = 'admin', email_verified = true, blocked = false`);
      // Only one admin: demote anyone else who had the role.
      await db.execute(sql`update "user" set role = 'customer' where role = 'admin' and email <> ${admin}`);
      ok(`admin account: ${admin} (sign in with Google, then set up the authenticator app)`);
    }

    const missing = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "ADMIN_EMAIL"].filter((k) => !process.env[k]);
    if ((process.env.BETTER_AUTH_SECRET ?? "").length < 32) warn("BETTER_AUTH_SECRET should be 32+ random characters: openssl rand -base64 32");
    if (missing.length) warn(`still to fill in .env.local: ${missing.join(", ")}`);
    console.log("\nDone. Start the store with `npm run dev`.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("\nSetup failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
