import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { AppError } from "../errors";
import { safeEqual } from "../security/crypto";
import { adminEmail } from "./admin-email";
import { isLocalDev, isLoopbackRequest, signSessionToken } from "./dev-login";

/**
 * Admin password (replaces Google + authenticator as the way into the admin).
 *
 * - The hash is an `account` row with providerId "admin-password" on the ADMIN_EMAIL user,
 *   never in `settings` (which the admin API lists and patches).
 * - No hash yet = first sign-in: the starting password is ADMIN_PASSWORD from the
 *   environment, or "admin" ONLY on a local development setup (not production, database
 *   on this machine, request to localhost). Anywhere else with no ADMIN_PASSWORD: refused.
 *   After that first sign-in the admin must choose a new password before anything else.
 * - A sign-in lasts ADMIN_SESSION_DAYS (default 400, the most browsers keep a cookie):
 *   that browser stays signed in. Changing the password signs out every other browser.
 */

export const ADMIN_PASSWORD_PROVIDER = "admin-password";
export const ADMIN_PASSWORD_MIN = 8;
export const ADMIN_SESSION_DAYS = Math.min(400, Math.max(1, Number(process.env.ADMIN_SESSION_DAYS ?? 400) || 400));
const LOCAL_DEFAULT = "admin";
const WRONG = "That password isn't right.";

/** The password that works before one is chosen, or null when none may be used here. */
export function initialPassword(req: Request | null, env: NodeJS.ProcessEnv = process.env): string | null {
  const fromEnv = env.ADMIN_PASSWORD?.trim();
  if (fromEnv) return fromEnv;
  if (isLocalDev(env) && (!req || isLoopbackRequest(req))) return LOCAL_DEFAULT;
  return null;
}

async function storedHash(db: DB, userId: string) {
  const row = await db.query.account.findFirst({
    where: and(eq(s.account.userId, userId), eq(s.account.providerId, ADMIN_PASSWORD_PROVIDER)),
  });
  return row?.password ?? null;
}

/** True once the admin has chosen their own password. */
export async function hasAdminPassword(db: DB, userId: string) {
  return Boolean(await storedHash(db, userId));
}

function requireAdminEmail() {
  const email = adminEmail();
  if (!email) throw new AppError("not_configured", "ADMIN_EMAIL isn't set on the server.", 503);
  return email;
}

/** The ADMIN_EMAIL user, created (or repaired) as the admin if needed. Only after the password checked out. */
async function ensureAdminUser(db: DB) {
  const email = requireAdminEmail();
  let user = await db.query.user.findFirst({ where: eq(s.user.email, email) });
  if (!user) {
    [user] = await db.insert(s.user).values({ id: randomUUID(), name: "Store admin", email, emailVerified: true, role: "admin" }).returning();
  } else if (user.role !== "admin" || !user.emailVerified) {
    [user] = await db.update(s.user).set({ role: "admin", emailVerified: true }).where(eq(s.user.id, user.id)).returning();
  }
  if (user.blocked) throw new AppError("blocked", WRONG, 401);
  return user;
}

/** Checks the password and opens a long-lived admin session. Same answer for every failure. */
export async function adminPasswordLogin(db: DB, password: string, req: Request, meta: { ip: string | null; userAgent: string | null }) {
  // Read-only until the password checks out.
  const existing = await db.query.user.findFirst({ where: eq(s.user.email, requireAdminEmail()) });
  if (existing?.blocked) throw new AppError("bad_password", WRONG, 401);
  const hash = existing ? await storedHash(db, existing.id) : null;
  let ok = false;
  let mustChange = false;
  if (hash) {
    ok = await verifyPassword({ hash, password });
  } else {
    const initial = initialPassword(req);
    if (!initial) {
      throw new AppError(
        "setup_needed",
        "No admin password is set yet. Add ADMIN_PASSWORD to the server's environment settings, restart, and sign in with it.",
        503,
      );
    }
    ok = safeEqual(password, initial);
    mustChange = true;
  }
  if (!ok) throw new AppError("bad_password", WRONG, 401);
  const user = await ensureAdminUser(db);

  const token = randomBytes(24).toString("base64url");
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_DAYS * 86400_000);
  await db.insert(s.session).values({ id: sessionId, token, userId: user.id, expiresAt, ipAddress: meta.ip, userAgent: (meta.userAgent ?? "").slice(0, 300) });
  await db.insert(s.adminPasswordSession).values({ sessionId });
  return { user, sessionId, token: signSessionToken(token, process.env.BETTER_AUTH_SECRET!), expiresAt, mustChange };
}

/**
 * Sets a new admin password. Needs the current one (or the starting one on first sign-in).
 * Signs out every other session of the admin.
 */
export async function changeAdminPassword(db: DB, userId: string, sessionId: string, current: string, next: string, req: Request | null) {
  const hash = await storedHash(db, userId);
  const initial = initialPassword(req);
  const currentOk = hash ? await verifyPassword({ hash, password: current }) : Boolean(initial) && safeEqual(current, initial!);
  if (!currentOk) throw new AppError("bad_password", "Your current password isn't right.", 400);
  if (next.length < ADMIN_PASSWORD_MIN) throw new AppError("weak_password", `Use at least ${ADMIN_PASSWORD_MIN} characters.`, 400);
  if (next.length > 128) throw new AppError("weak_password", "Use 128 characters or fewer.", 400);
  if (next.toLowerCase() === LOCAL_DEFAULT || (initial && next === initial) || next === current)
    throw new AppError("weak_password", "Choose a new password, not the starting one.", 400);

  const newHash = await hashPassword(next);
  const existing = await db.query.account.findFirst({
    where: and(eq(s.account.userId, userId), eq(s.account.providerId, ADMIN_PASSWORD_PROVIDER)),
  });
  if (existing) {
    await db.update(s.account).set({ password: newHash, updatedAt: new Date() }).where(eq(s.account.id, existing.id));
  } else {
    await db.insert(s.account).values({ id: randomUUID(), accountId: userId, providerId: ADMIN_PASSWORD_PROVIDER, userId, password: newHash });
  }
  // Every other browser signed in as the admin is signed out.
  await db.delete(s.session).where(and(eq(s.session.userId, userId), ne(s.session.id, sessionId)));
}

/** True once the ADMIN_EMAIL account has its own password (for the sign-in screen's hint). */
export async function adminPasswordChosen(db: DB) {
  const email = adminEmail();
  if (!email) return false;
  const user = await db.query.user.findFirst({ where: eq(s.user.email, email) });
  return user ? hasAdminPassword(db, user.id) : false;
}

/**
 * Forgotten password: removes the chosen password and signs the admin out everywhere,
 * so the starting password (ADMIN_PASSWORD, or "admin" on a local setup) works once again.
 */
export async function resetAdminPassword(db: DB) {
  const email = requireAdminEmail();
  const user = await db.query.user.findFirst({ where: eq(s.user.email, email) });
  if (!user) return { email, reset: false };
  await db.delete(s.account).where(and(eq(s.account.userId, user.id), eq(s.account.providerId, ADMIN_PASSWORD_PROVIDER)));
  await db.delete(s.session).where(eq(s.session.userId, user.id));
  return { email, reset: true };
}

/** True when this session signed in with the admin password. */
export async function isPasswordSession(db: DB, sessionId: string) {
  return Boolean(await db.query.adminPasswordSession.findFirst({ where: eq(s.adminPasswordSession.sessionId, sessionId) }));
}
