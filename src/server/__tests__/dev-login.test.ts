import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { createDevAdminSession, devAdminLoginEnabled } from "../auth/dev-login";
import { checkAdmin } from "../auth/admin";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

const ok = {
  NODE_ENV: "development",
  ALLOW_DEV_ADMIN_LOGIN: "1",
  ADMIN_EMAIL: "owner@example.com",
  BETTER_AUTH_SECRET: "dev-login-secret-dev-login-secret-12345",
  DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable",
} as unknown as NodeJS.ProcessEnv;

describe("dev admin login gate", () => {
  it("is on only in non-production, with the flag, a local database and secrets", () => {
    expect(devAdminLoginEnabled(ok)).toBe(true);
    expect(devAdminLoginEnabled({ ...ok, DATABASE_URL: "postgresql://u:p@localhost/db" })).toBe(true);
    expect(devAdminLoginEnabled({ ...ok, NODE_ENV: "production" })).toBe(false);
    expect(devAdminLoginEnabled({ ...ok, ALLOW_DEV_ADMIN_LOGIN: "true" })).toBe(false);
    expect(devAdminLoginEnabled({ ...ok, ALLOW_DEV_ADMIN_LOGIN: undefined })).toBe(false);
    expect(devAdminLoginEnabled({ ...ok, DATABASE_URL: "postgresql://u:p@ep-x.eu.aws.neon.tech/db?sslmode=require" })).toBe(false);
    expect(devAdminLoginEnabled({ ...ok, DATABASE_URL: "postgresql://u:p@127.0.0.1.evil.example/db" })).toBe(false);
    expect(devAdminLoginEnabled({ ...ok, DATABASE_URL: undefined })).toBe(false);
    expect(devAdminLoginEnabled({ ...ok, ADMIN_EMAIL: "" })).toBe(false);
    expect(devAdminLoginEnabled({ ...ok, BETTER_AUTH_SECRET: "short" })).toBe(false);
  });
});

describe("dev admin session", () => {
  it("refuses when disabled, and otherwise passes the normal admin check (incl. sensitive)", async () => {
    const saved = { ...process.env };
    Object.assign(process.env, { ...ok, ALLOW_DEV_ADMIN_LOGIN: "" });
    await expect(createDevAdminSession(db, { ip: null, userAgent: null })).rejects.toThrow(/not enabled/);
    Object.assign(process.env, ok);
    try {
      const r = await createDevAdminSession(db, { ip: "127.0.0.1", userAgent: "test" });
      expect(r.totp).toBeNull(); // never sets up an authenticator
      expect(r.cookie.value).toContain(".");
      const sess = await db.query.session.findFirst({ where: eq(s.session.id, r.sessionId) });
      const who = { user: { id: r.userId, email: r.email, role: "admin", blocked: false }, session: { id: r.sessionId, createdAt: sess!.createdAt } };
      // Counts as an admin-password sign-in; the starting password still has to be replaced.
      await expect(checkAdmin(db, who)).rejects.toMatchObject({ code: "password_change_required" });
      const admin = await checkAdmin(db, who, { sensitive: true, allowPasswordChange: true });
      expect(admin.user.role).toBe("admin");
      await createDevAdminSession(db, { ip: null, userAgent: null });
      const accounts = await db.select().from(s.account).where(eq(s.account.userId, r.userId));
      expect(accounts.filter((a) => a.providerId === "google")).toHaveLength(1);
    } finally {
      for (const k of Object.keys(ok)) process.env[k] = saved[k];
    }
  });
});
