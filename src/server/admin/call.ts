import "server-only";
import { headers as nextHeaders } from "next/headers";
import { connection } from "next/server";
import { createAdminHandler } from "./router";
import { adminRoutes } from "./routes";
import { appUrl } from "../payments/config";

/**
 * Runs an admin endpoint from server code (Server Components and Server Actions)
 * through exactly the same guarded router as /api/admin/*, using the current
 * request's cookies. So every loader and action gets the full admin check.
 */
const run = createAdminHandler(adminRoutes);

export type AdminResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string; details?: unknown };

export async function adminCall<T = unknown>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  opts: { body?: unknown; query?: Record<string, string | number | boolean | undefined | null> } = {},
): Promise<AdminResult<T>> {
  await connection(); // request-time only (the admin check reads the clock)
  const h = new Headers(await nextHeaders());
  h.delete("content-length");
  if (opts.body !== undefined) h.set("content-type", "application/json");
  const url = new URL(`/api/admin/${path.replace(/^\/+/, "")}`, appUrl());
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  const req = new Request(url, { method, headers: h, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  const res = await run(
    req,
    url.pathname
      .replace(/^\/api\/admin\//, "")
      .split("/")
      .filter(Boolean),
  );
  const type = res.headers.get("content-type") ?? "";
  const data = type.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string; details?: unknown } }).error;
    return { ok: false, status: res.status, code: e?.code ?? "error", message: e?.message ?? "Something went wrong", details: e?.details };
  }
  return { ok: true, data: data as T };
}
