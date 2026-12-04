import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { isLocalDev, isLoopbackRequest } from "@/server/auth/dev-login";
import { getAdminGate } from "@/server/admin/pages";
import { getDb } from "@/db";
import { adminPasswordChosen } from "@/server/auth/admin-password";

export type AdminContext =
  | { mode: "preview" }
  | { mode: "live"; user: { id: string; name: string; email: string } }
  /** Nobody signed in to the admin: show the password sign-in. */
  | { mode: "login"; localDefault: boolean }
  /** Signed in with the starting password: must choose their own first. */
  | { mode: "password" }
  /** Signed in as the admin, but the authenticator step is still to do. */
  | { mode: "2fa"; code: "2fa_required" | "2fa_setup_required"; message: string }
  /** Signed in, but not allowed (not the admin account). */
  | { mode: "refused"; code: string; message: string };

/**
 * The admin gate, called by the admin layout AND by every admin page (layouts
 * don't re-run on client navigation and pages can be requested on their own).
 * Wraps getAdminGate() from the backend (admin-password session + ADMIN_EMAIL +
 * admin role + own password chosen + 2FA if turned on). Call inside <Suspense>: it is per-request.
 *
 * Callers must render no admin content unless mode is "preview" or "live".
 */
export async function requireAdmin(path: string = "/admin"): Promise<AdminContext> {
  // Always decide per request (never prerender the gate's answer).
  await connection();
  const gate = await getAdminGate();
  if (gate.mode === "preview") return { mode: "preview" };
  if (gate.mode === "live") return { mode: "live", user: gate.user };

  void path;
  // Signed out, or signed in to the shop as someone else: ask for the admin password.
  if (gate.code === "login_required" || gate.code === "not_admin")
    return {
      mode: "login",
      localDefault: !process.env.ADMIN_PASSWORD?.trim() && isLocalDev() && (await isLoopbackHost()) && !(await adminPasswordChosen(getDb())),
    };
  if (gate.code === "password_change_required") return { mode: "password" };
  if (gate.code === "2fa_required" || gate.code === "2fa_setup_required") return { mode: "2fa", code: gate.code, message: gate.message };
  return { mode: "refused", code: gate.code, message: gate.message };
}

/** True when the page may render admin content. */
export const allowed = (c: AdminContext): c is Extract<AdminContext, { mode: "preview" | "live" }> => c.mode === "preview" || c.mode === "live";

/** The page was requested on localhost (the "admin" starting-password hint is only shown there). */
async function isLoopbackHost() {
  const h = await headers();
  return isLoopbackRequest(new Request("http://localhost/", { headers: { host: h.get("host") ?? "", "x-forwarded-host": h.get("x-forwarded-host") ?? "" } }));
}
