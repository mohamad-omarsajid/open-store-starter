import { eq } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { AppError, forbidden, unauthorized } from "../errors";
import { getSetting } from "../settings";
import { decrypt, encrypt, sha256 } from "../security/crypto";
import { isAdminEmail } from "./admin-email";
import { hasAdminPassword, isPasswordSession } from "./admin-password";
import { newBackupCodes, newSecret, otpauthUri, verifyCode } from "./totp";

export type AdminSessionInput = {
  user: { id: string; email: string; role: string; blocked: boolean };
  session: { id: string; createdAt: Date };
};

export type AdminCheckOptions = {
  /** Needs a 2FA check within the last few minutes (refunds, keys, settings...). */
  sensitive?: boolean;
  /** 2FA setup/verify endpoints themselves. */
  allowWithoutTotp?: boolean;
  /** The change-password endpoint (allowed before the starting password is replaced). */
  allowPasswordChange?: boolean;
};

/**
 * The server-side admin check, run on every admin request:
 * valid session that signed in with the admin password + email equals ADMIN_EMAIL +
 * admin role in the database + its own password chosen (not the starting one) +
 * 2FA passed if the owner turned the authenticator on (fresh for sensitive actions).
 * The session doesn't expire on a timer (see admin-password.ts).
 * Throws AppError (401/403) with a code the admin UI can act on.
 */
export async function checkAdmin(db: DB, current: AdminSessionInput | null, opts: AdminCheckOptions = {}) {
  if (!current) throw unauthorized("Sign in with the admin password", "login_required");
  const { user, session } = current;
  if (!isAdminEmail(user.email)) throw forbidden("Not allowed", "not_admin");
  const fresh = await db.query.user.findFirst({ where: eq(s.user.id, user.id) });
  if (!fresh || fresh.role !== "admin" || fresh.blocked || !isAdminEmail(fresh.email)) throw forbidden("Not allowed", "not_admin");
  // Only a sign-in with the admin password opens the admin (not Google or the shop's email form).
  if (!(await isPasswordSession(db, session.id))) throw unauthorized("Sign in with the admin password", "login_required");
  const passwordChosen = await hasAdminPassword(db, user.id);
  if (!passwordChosen && !opts.allowPasswordChange) {
    throw forbidden("Choose your own password to replace the starting one", "password_change_required");
  }

  const security = await getSetting(db, "security");
  const totp = await db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, user.id) });
  const totpOn = Boolean(totp?.enabled);
  // Still on the starting password: only the change-password step runs, without the authenticator.
  if (!opts.allowWithoutTotp && passwordChosen) {
    if (security.adminTotpRequired && !totpOn) throw forbidden("Set up your authenticator app first", "2fa_setup_required");
    if (totpOn) {
      const step = await db.query.adminStepUp.findFirst({ where: eq(s.adminStepUp.sessionId, session.id) });
      if (!step) throw forbidden("Enter the code from your authenticator app", "2fa_required");
      if (opts.sensitive && Date.now() - step.verifiedAt.getTime() > security.stepUpFreshMinutes * 60_000) {
        throw forbidden("Confirm this action with a code from your authenticator app", "2fa_fresh_required");
      }
    }
  }
  return { user: fresh, sessionId: session.id, totpEnabled: totpOn, totpRequired: security.adminTotpRequired };
}

// ---------------------------------------------------------------------------
// Authenticator app (TOTP) for the admin
// ---------------------------------------------------------------------------

export async function totpStatus(db: DB, userId: string, sessionId: string) {
  const [row, security, step] = await Promise.all([
    db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, userId) }),
    getSetting(db, "security"),
    db.query.adminStepUp.findFirst({ where: eq(s.adminStepUp.sessionId, sessionId) }),
  ]);
  return {
    enabled: Boolean(row?.enabled),
    required: security.adminTotpRequired,
    verifiedAt: step?.verifiedAt ?? null,
    backupCodesLeft: row?.backupCodes.length ?? 0,
  };
}

/** Starts setup: a new secret, saved encrypted but not active until a code proves the app has it. */
export async function startTotpSetup(db: DB, user: { id: string; email: string }, issuer: string) {
  const existing = await db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, user.id) });
  if (existing?.enabled) throw new AppError("already_enabled", "Two-factor is already on", 409);
  const secret = newSecret();
  await db
    .insert(s.adminTotp)
    .values({ userId: user.id, secretEnc: encrypt(secret), enabled: false, backupCodes: [] })
    .onConflictDoUpdate({ target: s.adminTotp.userId, set: { secretEnc: encrypt(secret), enabled: false, backupCodes: [] } });
  return { secret, uri: otpauthUri(secret, user.email, issuer) };
}

async function markStepUp(db: DB, sessionId: string) {
  const now = new Date();
  await db
    .insert(s.adminStepUp)
    .values({ sessionId, verifiedAt: now })
    .onConflictDoUpdate({ target: s.adminStepUp.sessionId, set: { verifiedAt: now } });
  return now;
}

/** Confirms setup with a first code. Returns one-time backup codes (shown once). */
export async function enableTotp(db: DB, userId: string, sessionId: string, code: string) {
  const row = await db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, userId) });
  if (!row) throw new AppError("no_setup", "Start setup first", 400);
  if (row.enabled) throw new AppError("already_enabled", "Two-factor is already on", 409);
  const step = verifyCode(decrypt(row.secretEnc), code);
  if (step === null) throw new AppError("bad_code", "That code didn't match. Check your phone's clock and try again.", 400);
  const codes = newBackupCodes();
  await db
    .update(s.adminTotp)
    .set({ enabled: true, lastUsedStep: step, backupCodes: codes.map((c) => sha256(c)) })
    .where(eq(s.adminTotp.userId, userId));
  await markStepUp(db, sessionId);
  return { backupCodes: codes };
}

/** The 2FA check. Accepts an authenticator code or a one-time backup code. */
export async function verifyTotp(db: DB, userId: string, sessionId: string, input: { code?: string; backupCode?: string }) {
  const row = await db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, userId) });
  if (!row?.enabled) throw new AppError("not_enabled", "Two-factor isn't set up", 400);
  if (input.backupCode) {
    const h = sha256(input.backupCode.trim().toLowerCase());
    if (!row.backupCodes.includes(h)) throw new AppError("bad_code", "That backup code isn't valid", 400);
    await db
      .update(s.adminTotp)
      .set({ backupCodes: row.backupCodes.filter((c) => c !== h) })
      .where(eq(s.adminTotp.userId, userId));
  } else {
    const step = verifyCode(decrypt(row.secretEnc), input.code ?? "", { lastUsedStep: row.lastUsedStep });
    if (step === null) throw new AppError("bad_code", "That code didn't match", 400);
    await db.update(s.adminTotp).set({ lastUsedStep: step }).where(eq(s.adminTotp.userId, userId));
  }
  return { verifiedAt: await markStepUp(db, sessionId) };
}

/**
 * Turns 2FA off. Needs a valid code right now and an explicit confirmation,
 * and sets "required" off so the admin isn't locked out.
 */
export async function disableTotp(db: DB, userId: string, sessionId: string, code: string) {
  await verifyTotp(db, userId, sessionId, { code });
  await db.delete(s.adminTotp).where(eq(s.adminTotp.userId, userId));
  const { updateSetting } = await import("../settings");
  await updateSetting(db, "security", { adminTotpRequired: false });
  return {
    warning: "Two-factor is off. Anyone who gets into the admin Google account can now run your store. Turn it back on in Settings.",
  };
}
