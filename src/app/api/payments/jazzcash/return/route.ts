import { getDb, hasDatabase } from "@/db";
import { invalidateCatalog } from "@/server/cache";
import { notifyOrder } from "@/server/orders/notify";
import { appUrl } from "@/server/payments/config";
import { handleJazzcashReturn } from "@/server/payments/jazzcash";
import { orderReturnUrl } from "@/server/payments/urls";
import { clientIp } from "@/server/http";
import { hit } from "@/server/security/rate-limit";

/**
 * POST /api/payments/jazzcash/return  (pp_ReturnURL)
 * JazzCash posts the result here from the buyer's browser (application/x-www-form-urlencoded,
 * cross-site, so this exact path is exempt from the proxy's Origin check, like the webhooks).
 * pp_SecureHash is verified before anything happens; each pp_TxnRefNo is applied once.
 * Then the buyer is sent (303) to the order page.
 */
export async function POST(req: Request) {
  if (!hasDatabase()) return new Response("Not found", { status: 404 });
  const limited = await hit(`jazzcash-return:${clientIp(req)}`, 60, 60);
  if (!limited.ok) return new Response("Too many requests", { status: 429, headers: { "retry-after": String(limited.retryAfter) } });

  const raw = await req.text();
  if (raw.length > 64 * 1024) return new Response("Too large", { status: 413 });
  const fields: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(raw)) if (k.length <= 40) fields[k] = v.slice(0, 1000);

  const db = getDb();
  let result;
  try {
    result = await handleJazzcashReturn(db, fields);
  } catch (err) {
    console.error("[jazzcash:return] processing failed:", err);
    return new Response("We couldn't record your JazzCash payment yet. Please check your order page or contact us.", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  if (!result.ok) {
    console.warn(`[jazzcash:return] rejected: ${result.reason}`);
    return new Response(result.reason === "disabled" ? "Not found" : "Invalid signature", {
      status: result.reason === "disabled" ? 404 : 400,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  if (result.orderId && result.outcome !== "duplicate" && result.outcome !== "pending" && result.outcome !== "unknown_order") {
    if (result.outcome === "failed") invalidateCatalog();
    try {
      await notifyOrder(db, result.orderId);
    } catch (err) {
      console.error("[jazzcash:return] notify failed:", err);
    }
  }
  return Response.redirect(result.orderNumber ? orderReturnUrl(appUrl(), result.orderNumber) : `${appUrl()}/account`, 303);
}

/** A plain visit (e.g. reload) has nothing to verify: go to the account page. */
export function GET() {
  return Response.redirect(`${appUrl()}/account`, 303);
}
