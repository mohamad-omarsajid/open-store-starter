import { eq } from "drizzle-orm";
import { getDb, hasDatabase } from "@/db";
import * as s from "@/db/schema";
import { appUrl, paymentContext } from "@/server/payments/config";
import { getPlugin } from "@/server/payments/plugins";
import { paymentOrder } from "@/server/checkout/service";
import { orderReturnUrl } from "@/server/payments/urls";

/**
 * Where a gateway sends the buyer back (e.g. PayPal after approval). The plugin may
 * finish the gateway step (PayPal capture), but this never marks an order paid:
 * only the verified webhook does. Then the buyer lands on the confirmation page.
 */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const url = new URL(req.url);
  const number = url.searchParams.get("order") ?? "";
  const plugin = getPlugin(provider);
  if (plugin?.handleReturn && hasDatabase() && /^[A-Z0-9-]{4,40}$/.test(number)) {
    const db = getDb();
    const order = await db.query.orders.findFirst({ where: eq(s.orders.number, number) });
    if (order && order.paymentProvider === provider && order.paymentStatus !== "paid") {
      try {
        const ctx = await paymentContext(db, plugin);
        await plugin.handleReturn(url.searchParams, paymentOrder(order, ctx.storeName), ctx);
      } catch (err) {
        console.error(`[return:${provider}]`, err);
      }
    }
  }
  return Response.redirect(orderReturnUrl(appUrl(), number), 303);
}
