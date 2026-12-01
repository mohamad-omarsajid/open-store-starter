import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { encrypt } from "../security/crypto";
import { adminEmail } from "./admin-email";
import { newSecret, otpauthUri } from "./totp";
import { ADMIN_SESSION_MAX_HOURS } from "./admin";

/**
 * LOCAL DEVELOPMENT ONLY: sign in as the admin without Google (which usually isn't set up locally).
 *
 * Enabled only when ALL hold:
 *  - NODE_ENV is not "production" (so never in `next build`/`next start` output),
 *  - ALLOW_DEV_ADMIN_LOGIN=1,
 *  - DATABASE_URL points at localhost / 127.0.0.1 / ::1,
 *  - ADMIN_EMAIL and BETTER_AUTH_SECRET are set.
 * Otherwise the route answers 404 and this module refuses.
 *
 * It creates the same rows a real Google sign-in creates (Google account link, session), so the
 * normal admin check still runs unchanged. 2FA: if no authenticator is set up yet, one is created and
 * its secret returned once; this sign-in counts as the 2FA check for its own session (fresh for 10 min,
 * press the button again later). Production 2FA rules are untouched.
 */

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];

export function devAdminLoginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === "production") return false;
  if (env.ALLOW_DEV_ADMIN_LOGIN !== "1") return false;
  if (!env.ADMIN_EMAIL?.trim() || (env.BETTER_AUTH_SECRET ?? "").length < 32) return false;
  try {
    const db = new URL(env.DATABASE_URL ?? "");
    // libpq lets ?host= / ?hostaddr= override the host written in the URL.
    if (db.searchParams.has("host") || db.searchParams.has("hostaddr")) return false;
    return LOCAL_HOSTS.includes(db.hostname);
  } catch {
    return false;
  }
}

/** The request must be addressed to this machine (not a LAN IP, a tunnel or a rebinding DNS name). */
export function isLoopbackRequest(req: Request): boolean {
  const hostOnly = (h: string) => {
    const v = h.trim().toLowerCase();
    return v.startsWith("[") ? v.slice(0, v.indexOf("]") + 1) : v.split(":")[0];
  };
  if (!LOCAL_HOSTS.includes(hostOnly(req.headers.get("host") ?? ""))) return false;
  const fwd = req.headers.get("x-forwarded-host");
  return !fwd || LOCAL_HOSTS.includes(hostOnly(fwd));
}

/** Cookie value in Better Auth's format: encodeURIComponent(`${token}.${base64(HMAC-SHA256(secret, token))}`). */
export function signSessionToken(token: string, secret: string) {
  return encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`);
}

export async function createDevAdminSession(db: DB, meta: { ip: string | null; userAgent: string | null }) {
  if (!devAdminLoginEnabled()) throw new Error("Dev admin login is not enabled");
  const email = adminEmail()!;

  let user = await db.query.user.findFirst({ where: eq(s.user.email, email) });
  if (!user) {
    [user] = await db.insert(s.user).values({ id: randomUUID(), name: "Store admin", email, emailVerified: true, role: "admin" }).returning();
  } else if (user.role !== "admin" || user.blocked || !user.emailVerified) {
    [user] = await db.update(s.user).set({ role: "admin", blocked: false, emailVerified: true }).where(eq(s.user.id, user.id)).returning();
  }

  const google = await db.query.account.findFirst({ where: and(eq(s.account.userId, user.id), eq(s.account.providerId, "google")) });
  if (!google) {
    await db.insert(s.account).values({ id: randomUUID(), accountId: `dev-local-${user.id}`, providerId: "google", userId: user.id });
  }

  const token = randomBytes(24).toString("base64url");
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_MAX_HOURS * 3600_000);
  await db
    .insert(s.session)
    .values({ id: sessionId, token, userId: user.id, expiresAt, ipAddress: meta.ip, userAgent: `${meta.userAgent ?? ""} (dev login)`.slice(0, 300) });

  // Authenticator: keep an existing one; otherwise create it (secret shown once).
  let totp: { secret: string; uri: string } | null = null;
  const existing = await db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, user.id) });
  if (!existing?.enabled) {
    const secret = newSecret();
    await db
      .insert(s.adminTotp)
      .values({ userId: user.id, secretEnc: encrypt(secret), enabled: true, backupCodes: [] })
      .onConflictDoUpdate({ target: s.adminTotp.userId, set: { secretEnc: encrypt(secret), enabled: true, backupCodes: [], lastUsedStep: null } });
    totp = { secret, uri: otpauthUri(secret, email, "Store admin (local)") };
  }
  await db.insert(s.adminStepUp).values({ sessionId, verifiedAt: new Date() });

  return {
    userId: user.id,
    email,
    sessionId,
    cookie: { name: "store.session_token", value: signSessionToken(token, process.env.BETTER_AUTH_SECRET!), expiresAt },
    totp,
  };
}
