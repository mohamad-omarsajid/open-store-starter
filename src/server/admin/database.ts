import { sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import { rows } from "@/db/types";
import journal from "@/db/migrations/meta/_journal.json";

/**
 * Database status for Admin → Settings → Database. Never returns credentials:
 * the host is shown without user or password, and only the database name is added.
 */
export type DatabaseStatus = {
  configured: boolean;
  connected: boolean;
  kind: "temporary (PGlite dev)" | "postgres" | "not configured";
  /** true for the temporary development database (npm run db:dev): don't run a real shop on it */
  developmentOnly: boolean;
  note: string | null;
  host: string | null;
  database: string | null;
  serverVersion: string | null;
  latencyMs: number | null;
  migrationsApplied: number | null;
  migrationsExpected: number;
  migrationsUpToDate: boolean | null;
  productCount: number | null;
  lastCheckedAt: string;
  error: string | null;
};

/** "postgresql://user:pass@ep-x.eu.aws.neon.tech:5432/shop?sslmode=require" -> host "ep-x.eu.aws.neon.tech:5432", db "shop" */
export function describeUrl(url: string | undefined) {
  if (!url) return { host: null, database: null };
  try {
    const u = new URL(url);
    return { host: u.port ? `${u.hostname}:${u.port}` : u.hostname, database: decodeURIComponent(u.pathname.replace(/^\//, "")) || null };
  } catch {
    return { host: "(unreadable URL)", database: null };
  }
}

export function notConfiguredStatus(): DatabaseStatus {
  return {
    configured: false,
    connected: false,
    kind: "not configured",
    developmentOnly: false,
    note: "Not configured: set DATABASE_URL (see .env.example). The shop is showing the built-in sample data.",
    host: null,
    database: null,
    serverVersion: null,
    latencyMs: null,
    migrationsApplied: null,
    migrationsExpected: journal.entries.length,
    migrationsUpToDate: null,
    productCount: null,
    lastCheckedAt: new Date().toISOString(),
    error: null,
  };
}

export async function databaseStatus(db: DB, url = process.env.DATABASE_URL): Promise<DatabaseStatus> {
  if (!url) return notConfiguredStatus();
  const base = { ...notConfiguredStatus(), configured: true, note: null, ...describeUrl(url) };
  try {
    const t0 = performance.now();
    const [v] = rows<{ v: string }>(await db.execute(sql`select version() as v`));
    const latencyMs = Math.round((performance.now() - t0) * 10) / 10;
    const pglite = /pglite|emscripten|wasm32/i.test(v.v);
    let applied: number | null = null;
    try {
      applied = rows<{ n: number }>(await db.execute(sql`select count(*)::int as n from drizzle.__drizzle_migrations`))[0].n;
    } catch {
      applied = 0;
    }
    let productCount: number | null = null;
    try {
      productCount = rows<{ n: number }>(await db.execute(sql`select count(*)::int as n from products`))[0].n;
    } catch {
      productCount = null;
    }
    return {
      ...base,
      connected: true,
      kind: pglite ? "temporary (PGlite dev)" : "postgres",
      developmentOnly: pglite,
      note: pglite
        ? "Temporary development database (npm run db:dev). For development only: switch DATABASE_URL to Neon or another Postgres before taking real orders."
        : null,
      serverVersion: v.v.split(" on ")[0].slice(0, 60),
      latencyMs,
      migrationsApplied: applied,
      migrationsUpToDate: applied >= journal.entries.length,
      productCount,
    };
  } catch (err) {
    return { ...base, error: err instanceof Error ? err.message.replace(/postgres(ql)?:\/\/[^\s]+/gi, "[url]").slice(0, 200) : "Connection failed" };
  }
}

/** Live round trip: write a row, read it back, delete it, inside one transaction. */
export async function databaseRoundTrip(db: DB) {
  const key = `db-test:${crypto.randomUUID()}`;
  const t0 = performance.now();
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`insert into api_rate_limit (key, count, window_start) values (${key}, 1, now())`);
      const [r] = rows<{ count: number }>(await tx.execute(sql`select count from api_rate_limit where key = ${key}`));
      if (r?.count !== 1) throw new Error("Read-back did not match");
      await tx.execute(sql`delete from api_rate_limit where key = ${key}`);
    });
    return { ok: true as const, roundTripMs: Math.round((performance.now() - t0) * 10) / 10, checkedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message.slice(0, 200) : "Failed", checkedAt: new Date().toISOString() };
  }
}
