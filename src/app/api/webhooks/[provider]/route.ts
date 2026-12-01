import { getDb, hasDatabase } from "@/db";
import { invalidateCatalog } from "@/server/cache";
import { notifyOrder } from "@/server/orders/notify";
import { applyPaymentEvent } from "@/server/orders/service";
import { paymentContext, resolveSettings } from "@/server/payments/config";
import { getPlugin } from "@/server/payments/plugins";
import { clientIp } from "@/server/http";
import { hit } from "@/server/security/rate-limit";

/**
 * Payment gateway webhooks: /api/webhooks/stripe, /api/webhooks/paypal.
 * The raw body is verified by the plugin (signature) before anything happens;
 * each event is applied once (idempotent) inside a transaction.
 * Not behind the CSRF/Origin check (gateways don't send an Origin header).
 */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const plugin = getPlugin(provider);
  if (!plugin?.verifyWebhook || !hasDatabase()) return new Response("Not found", { status: 404 });
  // Generous limit (gateways retry in bursts); stops floods that would each trigger a signature check call.
  const limited = await hit(`webhook:${clientIp(req)}`, 300, 60);
  if (!limited.ok) return new Response("Too many requests", { status: 429, headers: { "retry-after": String(limited.retryAfter) } });
  const db = getDb();
  const { enabled } = await resolveSettings(db, plugin);
  if (!enabled) return new Response("Provider disabled", { status: 404 });

  const rawBody = await req.text();
  if (rawBody.length > 1024 * 1024) return new Response("Too large", { status: 413 });

  let events;
  try {
    events = await plugin.verifyWebhook({ rawBody, headers: req.headers }, await paymentContext(db, plugin));
  } catch (err) {
    console.warn(`[webhook:${provider}] rejected:`, err instanceof Error ? err.message : err);
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    for (const event of events) {
      const result = await applyPaymentEvent(db, provider, event);
      if ("orderId" in result && result.orderId) {
        if (result.outcome === "failed") invalidateCatalog();
        await notifyOrder(db, result.orderId);
      }
    }
  } catch (err) {
    // 500 makes the gateway retry later; the idempotency table makes the retry safe.
    console.error(`[webhook:${provider}] processing failed:`, err);
    return new Response("Error", { status: 500 });
  }
  return Response.json({ received: true });
}
