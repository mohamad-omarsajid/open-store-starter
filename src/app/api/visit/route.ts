import { createHash } from "node:crypto";
import { getDb, hasDatabase } from "@/db";
import * as s from "@/db/schema";
import { clientIp, handle, hasAnalyticsConsent } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

/**
 * Counts one visitor per day for the dashboard's conversion rate. Stores only a
 * salted hash of IP + browser + day (no cookies, no personal data).
 * Call once per page load from the storefront (fire-and-forget).
 */
export const POST = handle(async (req) => {
  // Visitor counting is optional analytics: only with consent (cookie store_consent includes "analytics").
  if (!hasDatabase() || !hasAnalyticsConsent(req)) return new Response(null, { status: 204 });
  await enforce(req, "visit");
  const ua = req.headers.get("user-agent") ?? "";
  if (/bot|crawl|spider|preview|monitor/i.test(ua)) return new Response(null, { status: 204 });
  const day = new Date().toISOString().slice(0, 10);
  const salt = process.env.BETTER_AUTH_SECRET ?? "store";
  const visitorHash = createHash("sha256")
    .update(`${salt}|${day}|${clientIp(req)}|${ua}`)
    .digest("hex")
    .slice(0, 32);
  await getDb().insert(s.siteVisits).values({ day, visitorHash }).onConflictDoNothing();
  return new Response(null, { status: 204 });
});
