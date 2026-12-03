/**
 * Forgot the admin password? `npm run admin:reset-password`
 *
 * Removes the chosen password and signs the admin out everywhere. Then open /admin and sign in
 * with the starting password: ADMIN_PASSWORD from your environment, or "admin" on your own
 * computer with the temporary database. You'll be asked to choose a new password straight away.
 * Run it where the store's DATABASE_URL is set (your computer, or your host's console).
 */
import path from "node:path";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(path.resolve(__dirname, ".."));

async function main() {
  const { getDb, hasDatabase } = await import("../src/db");
  const { resetAdminPassword } = await import("../src/server/auth/admin-password");
  if (!hasDatabase()) throw new Error("DATABASE_URL isn't set.");
  const r = await resetAdminPassword(getDb());
  console.log(
    r.reset
      ? `Admin password for ${r.email} removed and all its sessions signed out. Sign in with the starting password and choose a new one.`
      : `No admin account for ${r.email} yet: sign in with the starting password to create it.`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
