import { z } from "zod";
import { getDb, hasDatabase } from "@/db";
import { audit } from "@/server/audit";
import { getAuth } from "@/server/auth/auth";
import { adminPasswordLogin } from "@/server/auth/admin-password";
import { clientIp, handle, json } from "@/server/http";
import { enforce, enforceKey } from "@/server/security/rate-limit";

/**
 * POST /api/admin-login { password } — the way into the admin (see src/server/auth/admin-password.ts).
 * Same-origin only (CSRF check in src/proxy.ts), 5 tries a minute per IP and in total.
 * Sets the session cookie for a long-lived admin session and returns { ok, mustChange }.
 */
export const POST = handle(async (req) => {
  if (!hasDatabase()) return json({ error: { code: "no_database", message: "Connect a database to use the admin." } }, { status: 503 });
  await enforce(req, "admin2fa", "admin-login");
  await enforceKey("admin2fa", "admin-login");
  const { password } = z.object({ password: z.string().min(1).max(200) }).parse(await req.json().catch(() => ({})));
  const db = getDb();
  const ip = clientIp(req);
  let r: Awaited<ReturnType<typeof adminPasswordLogin>>;
  try {
    r = await adminPasswordLogin(db, password, req, { ip, userAgent: req.headers.get("user-agent") });
  } catch (err) {
    await audit(db, { actorUserId: null, actorEmail: null, action: "auth.admin_login_failed", entity: "session", entityId: null, data: {}, ip }).catch(() => {});
    throw err;
  }
  await audit(db, {
    actorUserId: r.user.id,
    actorEmail: r.user.email,
    action: "auth.admin_login",
    entity: "session",
    entityId: r.sessionId,
    data: { startingPassword: r.mustChange },
    ip,
  });

  // Same cookie Better Auth uses (name has a __Secure- prefix on https), kept for ADMIN_SESSION_DAYS.
  const { authCookies } = await getAuth().$context;
  const c = authCookies.sessionToken;
  const secure = c.attributes.secure ? "; Secure" : "";
  const res = json({ ok: true, mustChange: r.mustChange });
  res.headers.append(
    "set-cookie",
    `${c.name}=${r.token}; Path=/; Expires=${r.expiresAt.toUTCString()}; Max-Age=${Math.floor((r.expiresAt.getTime() - Date.now()) / 1000)}; HttpOnly; SameSite=Lax${secure}`,
  );
  return res;
});

export async function GET() {
  return new Response("Not found", { status: 404 });
}
