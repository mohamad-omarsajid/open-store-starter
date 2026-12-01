/**
 * npm run backup  — daily database backup (BRD: "daily database backups").
 *
 * Uses `pg_dump` when it is installed (a normal SQL dump you restore with `psql`).
 * Otherwise writes a gzipped JSON export of every table, which `npm run backup -- --restore <file>`
 * can load into an empty database that only has the tables (`npm run db:migrate`).
 * Keeps the newest BACKUP_KEEP files (default 14) in BACKUP_DIR (default ./backups).
 *
 * Schedule it daily (Hostinger cron / cron-job.org / GitHub Actions) and copy the folder off the server.
 * Neon also keeps point-in-time history; this is your own copy.
 */
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createGunzip, createGzip } from "node:zlib";
import { loadEnvConfig } from "@next/env";
import { Client } from "pg";

loadEnvConfig(process.cwd());

const dir = path.resolve(process.env.BACKUP_DIR ?? "backups");
const keep = Number(process.env.BACKUP_KEEP ?? 14);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

function pgDump(url: string, file: string) {
  return new Promise<boolean>((resolve) => {
    const child = spawn("pg_dump", ["--no-owner", "--no-privileges", "-f", file, url], { stdio: ["ignore", "inherit", "inherit"] });
    child.on("error", () => resolve(false));
    child.on("exit", (code) => resolve(code === 0));
  });
}

async function jsonExport(url: string, file: string) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    const tables = (await c.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public' order by tablename`)).rows.map(
      (r) => r.tablename,
    );
    async function* chunks() {
      yield `{"format":"store-backup-v1","createdAt":"${new Date().toISOString()}","tables":{`;
      for (const [i, t] of tables.entries()) {
        const { rows } = await c.query(`select * from "${t.replace(/"/g, "")}"`);
        yield `${i ? "," : ""}${JSON.stringify(t)}:${JSON.stringify(rows)}`;
      }
      yield "}}";
    }
    await pipeline(Readable.from(chunks()), createGzip(), createWriteStream(file));
    return tables.length;
  } finally {
    await c.end();
  }
}

/** Loads a JSON export into a database that has the tables but no rows (FK checks off during load). */
async function restore(url: string, file: string) {
  const parts: Buffer[] = [];
  await pipeline(createReadStream(file), createGunzip(), async function* (src) {
    for await (const chunk of src) parts.push(chunk as Buffer);
  });
  const data = JSON.parse(Buffer.concat(parts).toString("utf8")) as { format: string; tables: Record<string, Record<string, unknown>[]> };
  if (data.format !== "store-backup-v1") throw new Error("Not a store JSON backup");
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("begin");
    await c.query("set local session_replication_role = replica");
    for (const [table, rows] of Object.entries(data.tables)) {
      if (table === "__drizzle_migrations" || !rows.length) continue;
      const cols = Object.keys(rows[0]).filter((k) => k !== "search_vector"); // generated column
      const types = new Map(
        (
          await c.query<{ column_name: string; data_type: string }>(
            `select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1`,
            [table],
          )
        ).rows.map((r) => [r.column_name, r.data_type]),
      );
      for (const row of rows) {
        // json/jsonb go in as JSON text; Postgres arrays (text[]) as JS arrays; the rest as is.
        const values = cols.map((k) => {
          const v = row[k];
          const t = types.get(k);
          return (t === "jsonb" || t === "json") && v !== null ? JSON.stringify(v) : v;
        });
        await c.query(
          `insert into "${table}" (${cols.map((k) => `"${k}"`).join(",")}) values (${cols.map((_, i) => `$${i + 1}`).join(",")}) on conflict do nothing`,
          values,
        );
      }
      console.log(`  ✓ ${table}: ${rows.length}`);
    }
    await c.query("commit");
    await c.query(`refresh materialized view "search_terms"`);
  } catch (err) {
    await c.query("rollback");
    throw err;
  } finally {
    await c.end();
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const i = process.argv.indexOf("--restore");
  if (i > 0) {
    await restore(url, path.resolve(process.argv[i + 1] ?? ""));
    console.log("Restore finished.");
    return;
  }
  await mkdir(dir, { recursive: true });
  const sqlFile = path.join(dir, `store-${stamp}.sql`);
  if (!process.argv.includes("--json") && (await pgDump(url, sqlFile))) {
    console.log(`Backup written: ${sqlFile} (pg_dump)`);
  } else {
    await rm(sqlFile, { force: true });
    const jsonFile = path.join(dir, `store-${stamp}.json.gz`);
    const n = await jsonExport(url, jsonFile);
    console.log(`Backup written: ${jsonFile} (${n} tables, JSON; install pg_dump for SQL dumps)`);
  }
  const files = (await readdir(dir)).filter((f) => f.startsWith("store-")).sort();
  for (const old of files.slice(0, Math.max(0, files.length - keep))) await rm(path.join(dir, old));
}

main().catch((err) => {
  console.error("Backup failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
