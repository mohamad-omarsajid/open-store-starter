/**
 * TEST-ONLY: creates a signed-in admin session for end-to-end tests on a LOCAL database,
 * because a real Google sign-in can't run in a headless test.
 *
 * It does NOT change the admin rule: it creates the same rows a real Google sign-in and
 * 2FA setup would create (a Google account link, a session, an enabled authenticator with a
 * known secret, a passed 2FA check), so the normal server-side admin check still runs.
 *
 *   E2E_ALLOW=1 DATABASE_URL=postgresql://...@127.0.0.1:5433/... BETTER_AUTH_SECRET=... ADMIN_EMAIL=...
 *     npx tsx scripts/e2e-admin-session.ts
 *
 * Prints JSON: { cookieName, cookieValue, totpSecret }. Refuses to run unless E2E_ALLOW=1,
 * NODE_ENV is not production and the database is on localhost.
 */
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import type { DB } from "../src/db/types";
import { encrypt } from "../src/server/security/crypto";
import { newSecret } from "../src/server/auth/totp";

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  if (process.env.E2E_ALLOW !== "1" || process.env.NODE_ENV === "production" || !["127.0.0.1", "localhost", "::1"].includes(host)) {
    console.error("Refusing: test-only script. Needs E2E_ALLOW=1, a non-production NODE_ENV and a localhost DATABASE_URL.");
    process.exit(1);
  }
  const secret = process.env.BETTER_AUTH_SECRET;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!secret || !email) throw new Error("Set BETTER_AUTH_SECRET and ADMIN_EMAIL");

  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema }) as unknown as DB;
  try {
    const found = (await db.execute(sql`select id from "user" where email = ${email} and role = 'admin'`)) as unknown as { rows: { id: string }[] };
    const userId = found.rows[0]?.id;
    if (!userId) throw new Error("Admin user missing: run `npm run setup` with ADMIN_EMAIL first");

    await db.execute(sql`
      insert into account (id, account_id, provider_id, user_id) values (${randomUUID()}, ${"e2e-google-" + userId}, 'google', ${userId})
      on conflict do nothing`);
    const token = randomBytes(24).toString("base64url");
    const sessionId = randomUUID();
    await db.execute(sql`
      insert into session (id, token, user_id, expires_at, user_agent) values (${sessionId}, ${token}, ${userId}, now() + interval '2 hours', 'e2e')`);
    const totpSecret = newSecret();
    await db.execute(sql`
      insert into admin_totp (user_id, secret_enc, enabled, backup_codes) values (${userId}, ${encrypt(totpSecret)}, true, '[]'::jsonb)
      on conflict (user_id) do update set secret_enc = excluded.secret_enc, enabled = true, last_used_step = null`);
    await db.execute(sql`insert into admin_step_up (session_id, verified_at) values (${sessionId}, now())`);

    // Same format Better Auth uses: encodeURIComponent(`${token}.${base64(HMAC-SHA256(secret, token))}`)
    const sig = createHmac("sha256", secret).update(token).digest("base64");
    console.log(JSON.stringify({ cookieName: "store.session_token", cookieValue: encodeURIComponent(`${token}.${sig}`), totpSecret }));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
