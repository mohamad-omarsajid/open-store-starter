import "server-only";
import { getDb } from "@/db";
import * as s from "@/db/schema";

/** Security log (failed logins, refused admin attempts). Never throws. */
export async function logAuthEvent(e: { type: string; email?: string | null; userId?: string | null; ip?: string | null; detail?: string }) {
  try {
    await getDb()
      .insert(s.authEvents)
      .values({ type: e.type, email: e.email ?? null, userId: e.userId ?? null, ip: e.ip ?? null, detail: e.detail ?? null });
  } catch (err) {
    console.error("[auth-event] could not log", e.type, err);
  }
  if (e.type.includes("admin")) console.warn(`[security] ${e.type} email=${e.email ?? "-"} ip=${e.ip ?? "-"}`);
}
