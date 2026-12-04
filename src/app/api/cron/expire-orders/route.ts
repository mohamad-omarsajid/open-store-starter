import { getDb } from "@/db";
import { invalidateCatalog } from "@/server/cache";
import { AppError } from "@/server/errors";
import { handle, json, requireDatabase } from "@/server/http";
import { notifyOrder } from "@/server/orders/notify";
import { purgeGuestCarts } from "@/server/cart/service";
import { expireStaleOrders } from "@/server/orders/service";
import { safeEqual } from "@/server/security/crypto";
import { getSetting } from "@/server/settings";

/**
 * Cancels unpaid online orders older than the TTL so their stock goes back on sale.
 * Call every 10-15 minutes from a scheduler (Hostinger cron, cron-job.org, GitHub Actions):
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-store/api/cron/expire-orders
 * GET works too: Vercel Cron calls with GET and sends the same Bearer header when CRON_SECRET is set.
 */
export const POST = handle(async (req) => {
  requireDatabase();
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !safeEqual(given, secret)) throw new AppError("unauthorized", "Unauthorized", 401);
  const db = getDb();
  const { pendingPaymentTtlMinutes } = await getSetting(db, "orders");
  const cancelled = await expireStaleOrders(db, pendingPaymentTtlMinutes);
  if (cancelled.length) invalidateCatalog();
  for (const id of cancelled) await notifyOrder(db, id);
  const purgedGuestCarts = await purgeGuestCarts(db, 60);
  return json({ cancelled: cancelled.length, purgedGuestCarts });
});

export const GET = POST;
