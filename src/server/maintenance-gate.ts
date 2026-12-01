/**
 * Maintenance check for src/proxy.ts (Node.js runtime). Kept free of "server-only"
 * and of the app's pool: it uses one small connection and caches answers for 10 s,
 * so the proxy adds no noticeable cost per request.
 */
import { Pool } from "pg";

const TTL_MS = 10_000;
type Cached<T> = { value: T; at: number };

const g = globalThis as unknown as {
  __mgPool?: Pool;
  __mgState?: Cached<boolean>;
  __mgAdmins?: Map<string, Cached<boolean>>;
};

function pool() {
  if (!process.env.DATABASE_URL) return null;
  g.__mgPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 1, idleTimeoutMillis: 30_000 });
  return g.__mgPool;
}

export async function maintenanceEnabled(): Promise<boolean> {
  const now = Date.now();
  if (g.__mgState && now - g.__mgState.at < TTL_MS) return g.__mgState.value;
  const p = pool();
  let value = false;
  if (p) {
    try {
      const r = await p.query<{ enabled: boolean | null }>(`select (value->>'enabled')::boolean as enabled from settings where key = 'maintenance'`);
      value = Boolean(r.rows[0]?.enabled);
    } catch {
      value = false; // never lock the shop because the check failed
    }
  }
  g.__mgState = { value, at: now };
  return value;
}

/** True when the session cookie belongs to the admin (role admin + ADMIN_EMAIL). */
export async function isAdminSession(cookieValue: string | undefined): Promise<boolean> {
  if (!cookieValue) return false;
  const token = decodeURIComponent(cookieValue).split(".")[0];
  if (!token) return false;
  g.__mgAdmins ??= new Map();
  const now = Date.now();
  const hit = g.__mgAdmins.get(token);
  if (hit && now - hit.at < TTL_MS) return hit.value;
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const p = pool();
  let value = false;
  if (p && admin) {
    try {
      const r = await p.query<{ email: string; role: string }>(
        `select u.email, u.role from session s join "user" u on u.id = s.user_id where s.token = $1 and s.expires_at > now()`,
        [token],
      );
      value = r.rows[0]?.role === "admin" && r.rows[0]?.email.toLowerCase() === admin;
    } catch {
      value = false;
    }
  }
  if (g.__mgAdmins.size > 1000) g.__mgAdmins.clear();
  g.__mgAdmins.set(token, { value, at: now });
  return value;
}
