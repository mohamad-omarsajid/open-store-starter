import { getDb, hasDatabase } from "@/db";
import { audit } from "@/server/audit";
import { createDevAdminSession, devAdminLoginEnabled, isLoopbackRequest } from "@/server/auth/dev-login";
import { clientIp, handle, json } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

/**
 * POST /api/dev/admin-login — LOCAL DEVELOPMENT ONLY (see src/server/auth/dev-login.ts).
 * 404 unless NODE_ENV != production, ALLOW_DEV_ADMIN_LOGIN=1 and the database is on localhost.
 * Same-origin only (CSRF check in src/proxy.ts). Sets the admin session cookie and returns
 * { ok, redirect, totp? } (totp = the new authenticator secret, shown once).
 */
export const POST = handle(async (req) => {
  if (!devAdminLoginEnabled() || !hasDatabase() || !isLoopbackRequest(req)) return new Response("Not found", { status: 404 });
  await enforce(req, "admin2fa", "dev-login");
  const db = getDb();
  const r = await createDevAdminSession(db, { ip: clientIp(req), userAgent: req.headers.get("user-agent") });
  await audit(db, {
    actorUserId: r.userId,
    actorEmail: r.email,
    action: "auth.dev_login",
    entity: "session",
    entityId: r.sessionId,
    data: { totpCreated: Boolean(r.totp) },
    ip: clientIp(req),
  });
  console.warn(`[security] dev admin login used for ${r.email} (local development only)`);
  const res = json({ ok: true, redirect: process.env.ADMIN_PATH || "/admin", totp: r.totp });
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  res.headers.append("set-cookie", `${r.cookie.name}=${r.cookie.value}; Path=/; Expires=${r.cookie.expiresAt.toUTCString()}; HttpOnly; SameSite=Lax${secure}`);
  return res;
});

export async function GET() {
  return new Response("Not found", { status: 404 });
}
