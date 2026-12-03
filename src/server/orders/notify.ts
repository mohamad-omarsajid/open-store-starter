import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { sendEmail } from "../email/send";
import { orderStatusEmail } from "../email/templates";
import { getSettings } from "../settings";
import { appUrl } from "../payments/config";
import { isOfflineProvider } from "../payments/plugins";
import { statusLabels } from "./service";

/**
 * Emails the customer about every status change that hasn't been emailed yet.
 * Called after each order write (checkout, webhook, admin). Never throws: a mail
 * outage must not undo an order change. Events are marked so nothing is sent twice.
 */
export async function notifyOrder(db: DB, orderId: string) {
  try {
    const order = await db.query.orders.findFirst({ where: eq(s.orders.id, orderId) });
    if (!order || order.email === "deleted@invalid") return;
    const pending = await db
      .select()
      .from(s.orderEvents)
      .where(and(eq(s.orderEvents.orderId, orderId), eq(s.orderEvents.visibleToCustomer, true), isNull(s.orderEvents.emailedAt)))
      .orderBy(asc(s.orderEvents.createdAt));
    const statusEvents = pending.filter((e) => e.status);
    if (!statusEvents.length) return;
    // Online orders: skip the "placed" email; the "confirmed" one follows the payment.
    const toSend = statusEvents.filter((e) => !(e.status === "placed" && !isOfflineProvider(order.paymentProvider)));

    const cfg = await getSettings(db, ["store", "emailTemplates"]);
    const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, orderId));
    for (const e of toSend) {
      const status = e.status!;
      const msg = orderStatusEmail(
        {
          storeName: cfg.store.name,
          number: order.number,
          customerName: order.shippingAddress.name || "there",
          status,
          statusLabel: statusLabels[status],
          note: e.note,
          courier: order.courier,
          trackingNumber: order.trackingNumber,
          items: items.map((i) => ({ name: i.name, variantLabel: i.variantLabel, qty: i.qty, lineTotal: i.lineTotal })),
          total: order.total,
          currency: order.baseCurrency,
          trackUrl: `${appUrl()}/track?order=${encodeURIComponent(order.number)}`,
        },
        cfg.emailTemplates,
      );
      await sendEmail({ to: order.email, ...msg, replyTo: cfg.store.supportEmail });
    }
    for (const e of statusEvents) {
      await db.update(s.orderEvents).set({ emailedAt: new Date() }).where(eq(s.orderEvents.id, e.id));
    }
  } catch (err) {
    console.error("[notify] order email failed:", err);
  }
}
