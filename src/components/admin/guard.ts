import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminGate } from "@/server/admin/pages";

export type AdminContext =
  | { mode: "preview" }
  | { mode: "live"; user: { id: string; name: string; email: string } }
  /** Signed in as the admin, but the authenticator step is still to do. */
  | { mode: "2fa"; code: "2fa_required" | "2fa_setup_required"; message: string }
  /** Signed in, but not allowed (not the admin account, or not via Google). */
  | { mode: "refused"; code: string; message: string };

/**
 * The admin gate, called by the admin layout AND by every admin page (layouts
 * don't re-run on client navigation and pages can be requested on their own).
 * Wraps getAdminGate() from the backend (session + ADMIN_EMAIL + admin role +
 * Google + 2FA). Call inside <Suspense>: it is per-request.
 *
 * Callers must render no admin content unless mode is "preview" or "live".
 */
export async function requireAdmin(path: string = "/admin"): Promise<AdminContext> {
  // Always decide per request (never prerender the gate's answer).
  await connection();
  const gate = await getAdminGate();
  if (gate.mode === "preview") return { mode: "preview" };
  if (gate.mode === "live") return { mode: "live", user: gate.user };

  const next = encodeURIComponent(path.startsWith("/admin") ? path : "/admin");
  if (gate.code === "login_required") redirect(`/signin?next=${next}`);
  // Expired admin session: the old session still exists, so tell /signin not to bounce straight back here.
  if (gate.code === "reauth") redirect(`/signin?next=${next}&reauth=1`);
  if (gate.code === "2fa_required" || gate.code === "2fa_setup_required") return { mode: "2fa", code: gate.code, message: gate.message };
  return { mode: "refused", code: gate.code, message: gate.message };
}

/** True when the page may render admin content. */
export const allowed = (c: AdminContext): c is Extract<AdminContext, { mode: "preview" | "live" }> => c.mode === "preview" || c.mode === "live";
