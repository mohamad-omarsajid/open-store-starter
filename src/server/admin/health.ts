import type { DB } from "@/db/types";
import { getSetting } from "../settings";
import { providerAdminView } from "../payments/config";
import pkg from "../../../package.json";

/**
 * Health check for /admin: flags anything a student may have skipped during setup
 * (BRD risk: "students skip security steps").
 */
export async function healthCheck(db: DB) {
  const env = process.env;
  const checks: { key: string; ok: boolean; level: "danger" | "warning" | "info"; message: string }[] = [];
  const add = (key: string, ok: boolean, level: "danger" | "warning" | "info", message: string) => checks.push({ key, ok, level, message });

  add("database", Boolean(env.DATABASE_URL), "danger", "DATABASE_URL is set");
  add("auth_secret", (env.BETTER_AUTH_SECRET ?? "").length >= 32, "danger", "BETTER_AUTH_SECRET is at least 32 characters");
  add("admin_email", Boolean(env.ADMIN_EMAIL), "danger", "ADMIN_EMAIL is set");
  add(
    "google",
    Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    "info",
    "Google sign-in is configured (optional: customers can sign in with Google)",
  );
  const url = env.APP_URL ?? env.BETTER_AUTH_URL ?? "";
  add("https", url.startsWith("https://") || env.NODE_ENV !== "production", "danger", "APP_URL uses https in production");
  add("email", Boolean(env.RESEND_API_KEY && env.EMAIL_FROM), "warning", "Resend is configured (order and password emails)");
  add(
    "images",
    Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
    "warning",
    "Cloudinary is configured (image uploads)",
  );
  add("cron", Boolean(env.CRON_SECRET), "warning", "CRON_SECRET is set and a scheduler calls /api/cron/expire-orders");
  add("turnstile", Boolean(env.TURNSTILE_SECRET_KEY && env.NEXT_PUBLIC_TURNSTILE_SITE_KEY), "warning", "Cloudflare Turnstile bot protection is configured");
  add("admin_path", Boolean(env.ADMIN_PATH && env.ADMIN_PATH !== "/admin"), "info", "ADMIN_PATH hides the admin at a secret URL");
  add(
    "encryption_key",
    Boolean(env.ENCRYPTION_KEY),
    "info",
    "ENCRYPTION_KEY is set (otherwise secrets are encrypted with a key derived from BETTER_AUTH_SECRET)",
  );

  const security = await getSetting(db, "security");
  add("admin_2fa", security.adminTotpRequired, "info", "Optional: the admin also asks for an authenticator-app code");

  const providers = await providerAdminView(db);
  const enabled = providers.filter((p) => p.enabled);
  add("payments", enabled.length > 0, "danger", "At least one payment method is turned on");
  for (const p of enabled)
    add(`payment_${p.id}`, p.missing.length === 0, "danger", `${p.name} has all its keys${p.missing.length ? ` (missing: ${p.missing.join(", ")})` : ""}`);

  add("backups", true, "info", "Neon keeps point-in-time history; also schedule a daily pg_dump (see docs/BACKEND.md)");
  return { version: pkg.version, checks, ok: checks.every((c) => c.ok || c.level === "info") };
}

/** "New version available": compares package.json with the latest GitHub release of UPDATE_REPO (owner/name). */
export async function versionCheck() {
  const repo = process.env.UPDATE_REPO;
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return { current: pkg.version, latest: null, updateAvailable: false };
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "store-update-check" },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return { current: pkg.version, latest: null, updateAvailable: false };
    const data = (await res.json()) as { tag_name: string; html_url: string; name: string };
    const latest = data.tag_name.replace(/^v/, "");
    return { current: pkg.version, latest, url: data.html_url, updateAvailable: newer(latest, pkg.version) };
  } catch {
    return { current: pkg.version, latest: null, updateAvailable: false };
  }
}

function newer(a: string, b: string) {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
}
