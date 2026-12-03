import { getDb, hasDatabase } from "@/db";
import { getSessionFrom } from "@/server/auth/session";
import { appUrl } from "@/server/payments/config";
import { jazzcashStartPage } from "@/server/payments/jazzcash";
import { orderReturnUrl } from "@/server/payments/urls";
import { clientIp } from "@/server/http";
import { hit } from "@/server/security/rate-limit";

/**
 * GET /api/payments/jazzcash/start?order=<number>
 * Where checkout sends the buyer for JazzCash. Serves a page that posts the signed
 * form to JazzCash (auto-submit, with a "Continue to JazzCash" button if scripts are off).
 * The amount comes from the order in the database; only its signed-in owner sees the page
 * (it carries the merchant form fields). The CSP's form-action allows the JazzCash hosts.
 */
export async function GET(req: Request) {
  const number = (new URL(req.url).searchParams.get("order") ?? "").trim().toUpperCase();
  if (!hasDatabase() || !/^[A-Z0-9-]{4,40}$/.test(number)) return new Response("Not found", { status: 404 });
  const limited = await hit(`jazzcash-start:${clientIp(req)}`, 30, 60);
  if (!limited.ok) return new Response("Too many requests", { status: 429, headers: { "retry-after": String(limited.retryAfter) } });

  const session = await getSessionFrom(req.headers);
  if (!session) {
    const next = `/api/payments/jazzcash/start?order=${encodeURIComponent(number)}`;
    return Response.redirect(`${appUrl()}/signin?next=${encodeURIComponent(next)}`, 303);
  }
  const r = await jazzcashStartPage(getDb(), number, session.user.id);
  if (!r.ok) {
    // Already paid or cancelled: show the order instead of an error.
    if (r.orderNumber) return Response.redirect(orderReturnUrl(appUrl(), r.orderNumber), 303);
    return new Response(r.message, { status: r.status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  return new Response(r.html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, private",
      "referrer-policy": "no-referrer",
    },
  });
}
