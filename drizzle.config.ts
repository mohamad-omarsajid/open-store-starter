import { defineConfig } from "drizzle-kit";

/**
 * `npm run db:generate` writes a new numbered SQL migration into src/db/migrations
 * after you change src/db/schema.ts. `npm run db:migrate` (or `npm run setup`) applies them.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
