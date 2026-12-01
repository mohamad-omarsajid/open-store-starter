/**
 * npm run db:dev   — temporary development database in one command (no Postgres install, no Docker).
 * npm run db:local — the same server without running setup.
 *
 * Starts PGlite (real Postgres compiled to WebAssembly, with pg_trgm) behind the normal
 * Postgres protocol on 127.0.0.1:5433, then (with --setup) applies migrations and loads the
 * sample store if the database is empty. Data is kept in ./.data/pglite (gitignored); pass
 * --memory to keep nothing. Leave it running and, in another terminal: npm run dev
 *
 *   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable
 *
 * FOR DEVELOPMENT ONLY. Use Neon (or any managed Postgres) for a real shop.
 */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const memory = process.argv.includes("--memory");
const runSetup = process.argv.includes("--setup");
const port = Number(process.env.PGLITE_PORT ?? 5433);
const dataDir = path.resolve(process.env.PGLITE_DIR ?? ".data/pglite");
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`;

function setup() {
  return new Promise<number>((resolve) => {
    const cli = path.resolve("node_modules/tsx/dist/cli.mjs");
    const child = spawn(process.execPath, [cli, "--conditions=react-server", "scripts/setup.ts"], {
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: url },
    });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

async function main() {
  if (!memory) await mkdir(dataDir, { recursive: true });
  const db = await PGlite.create(memory ? undefined : dataDir, { extensions: { pg_trgm } });
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 10 });
  await server.start();
  console.log(
    `\nTemporary Postgres (PGlite, development only) on 127.0.0.1:${port} — ${memory ? "in memory" : `data in ${path.relative(process.cwd(), dataDir)}`}`,
  );
  console.log(`DATABASE_URL=${url}\n`);
  if (runSetup) {
    const code = await setup();
    if (code !== 0) console.error("Setup failed (see above). The database is still running.");
    else console.log("\nReady. Keep this running; in another terminal run: npm run dev");
  }
  const stop = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
