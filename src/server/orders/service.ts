import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { AppError, conflict, notFound } from "../errors";
import type { WebhookEvent } from "../payments/types";
import { isOfflineProvider } from "../payments/plugins";

export type OrderStatus = (typeof s.orderStatus.enumValues)[number];
export type PaymentStatus = (typeof s.paymentStatus.enumValues)[number];

/** Allowed manual status changes. Refunded is set by the refund flow, not by hand. */
export const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
  refunded: [],
};

export const statusLabels: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export function canTransition(from: OrderStatus, to: OrderStatus) {
  return nextStatuses[from].includes(to);
}

export async function addEvent(
  db: DB,
  e: {
    orderId: string;
    status?: OrderStatus | null;
    paymentStatus?: PaymentStatus | null;
    note?: string | null;
    actor: string;
    visibleToCustomer?: boolean;
  },
) {
  const [row] = await db
    .insert(s.orderEvents)
    .values({
      orderId: e.orderId,
      status: e.status ?? null,
      paymentStatus: e.paymentStatus ?? null,
      note: e.note ?? null,
      actor: e.actor,
      visibleToCustomer: e.visibleToCustomer ?? true,
    })
    .returning();
  return row;
}

async function lockOrder(db: DB, orderId: string) {
  const [order] = await db.select().from(s.orders).where(eq(s.orders.id, orderId)).for("update");
  if (!order) throw notFound("Order not found");
  return order;
}

/** Puts an order's stock back and frees its coupon use. Call inside a transaction. */
async function releaseOrder(db: DB, order: typeof s.orders.$inferSelect, actorUserId: string | null) {
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id));
  for (const item of items) {
    if (!item.variantId) continue;
    const [v] = await db
      .update(s.variants)
      .set({ stock: sql`${s.variants.stock} + ${item.qty}` })
      .where(eq(s.variants.id, item.variantId))
      .returning({ stock: s.variants.stock });
    if (v) {
      await db.insert(s.stockMovements).values({
        variantId: item.variantId,
        delta: item.qty,
        stockAfter: v.stock,
        reason: "order_cancelled",
        orderId: order.id,
        actorUserId,
      });
    }
  }
  if (order.couponId) {
    const deleted = await db.delete(s.couponRedemptions).where(eq(s.couponRedemptions.orderId, order.id)).returning({ id: s.couponRedemptions.id });
    if (deleted.length) {
      await db
        .update(s.coupons)
        .set({ usedCount: sql`greatest(${s.coupons.usedCount} - 1, 0)` })
        .where(eq(s.coupons.id, order.couponId));
    }
  }
}

/**
 * Cancels an order that has not shipped: stock goes back, coupon use is freed.
 * Paid orders must be refunded through the refund flow as well.
 */
export async function cancelOrder(
  db: DB,
  orderId: string,
  opts: { actor: string; actorUserId?: string | null; reason?: string; paymentStatus?: PaymentStatus },
) {
  return db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status === "cancelled") return { order, changed: false };
    if (!canTransition(order.status, "cancelled")) {
      throw conflict("cannot_cancel", `A ${statusLabels[order.status].toLowerCase()} order cannot be cancelled`);
    }
    await releaseOrder(tx, order, opts.actorUserId ?? null);
    const [updated] = await tx
      .update(s.orders)
      .set({ status: "cancelled", ...(opts.paymentStatus ? { paymentStatus: opts.paymentStatus } : {}) })
      .where(eq(s.orders.id, orderId))
      .returning();
    await addEvent(tx, {
      orderId,
      status: "cancelled",
      paymentStatus: opts.paymentStatus ?? null,
      note: opts.reason ?? null,
      actor: opts.actor,
    });
    return { order: updated, changed: true };
  });
}

/** Admin status change (Confirmed, Packed, Shipped, Delivered). Courier + tracking can ride along. */
export async function changeStatus(
  db: DB,
  orderId: string,
  to: OrderStatus,
  opts: { actor: string; actorUserId?: string | null; note?: string; courier?: string; trackingNumber?: string },
) {
  if (to === "cancelled") return cancelOrder(db, orderId, { actor: opts.actor, actorUserId: opts.actorUserId, reason: opts.note });
  if (to === "refunded") throw new AppError("use_refund", "Use a refund to mark an order refunded");
  return db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status === to) return { order, changed: false };
    if (!canTransition(order.status, to)) {
      throw conflict("bad_transition", `Cannot go from ${statusLabels[order.status]} to ${statusLabels[to]}`);
    }
    const [updated] = await tx
      .update(s.orders)
      .set({
        status: to,
        ...(opts.courier !== undefined ? { courier: opts.courier || null } : {}),
        ...(opts.trackingNumber !== undefined ? { trackingNumber: opts.trackingNumber || null } : {}),
      })
      .where(eq(s.orders.id, orderId))
      .returning();
    const tracking =
      to === "shipped" && (updated.courier || updated.trackingNumber)
        ? `${updated.courier ?? "Courier"}${updated.trackingNumber ? `, tracking ${updated.trackingNumber}` : ""}`
        : null;
    await addEvent(tx, { orderId, status: to, note: opts.note ?? tracking, actor: opts.actor });
    return { order: updated, changed: true };
  });
}

export async function setTracking(db: DB, orderId: string, courier: string | null, trackingNumber: string | null, actor: string) {
  const [updated] = await db.update(s.orders).set({ courier, trackingNumber }).where(eq(s.orders.id, orderId)).returning();
  if (!updated) throw notFound("Order not found");
  await addEvent(db, {
    orderId,
    note: `Tracking updated: ${courier ?? "Courier"}${trackingNumber ? ` ${trackingNumber}` : ""}`,
    actor,
  });
  return updated;
}

/** Cash on delivery: the admin marks the order paid once the courier hands over the cash. */
export async function markPaidOffline(db: DB, orderId: string, actor: string) {
  return db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!isOfflineProvider(order.paymentProvider)) throw new AppError("not_offline", "Only cash on delivery and manual payment orders are marked paid by hand");
    if (order.paymentStatus === "paid") return { order, changed: false };
    if (order.status === "cancelled") throw conflict("cancelled", "Order is cancelled");
    const [updated] = await tx.update(s.orders).set({ paymentStatus: "paid", paidAt: new Date() }).where(eq(s.orders.id, orderId)).returning();
    await addEvent(tx, { orderId, paymentStatus: "paid", note: order.paymentProvider === "cod" ? "Cash received" : "Payment received", actor });
    return { order: updated, changed: true };
  });
}

export type PaymentEventResult =
  | { outcome: "duplicate" }
  | { outcome: "ignored" | "unknown_order" | "mismatch" | "no_change"; orderId?: string }
  | { outcome: "paid" | "failed" | "refund_updated" | "paid_after_cancel"; orderId: string; statusChanged: boolean };

/**
 * Applies one verified gateway event. Idempotent: the (provider, event id) pair is
 * stored under a unique index in the same transaction as the order change, so a
 * replayed webhook is a no-op. The amount and currency must match what we charged.
 */
export async function applyPaymentEvent(db: DB, provider: string, event: WebhookEvent): Promise<PaymentEventResult> {
  return db.transaction(async (tx) => {
    const orderId = "orderId" in event ? event.orderId : null;
    const inserted = await tx
      .insert(s.paymentEvents)
      .values({
        provider,
        eventId: event.eventId,
        type: event.type,
        orderId,
        amount: "amount" in event ? (event.amount ?? null) : null,
        currency: "currency" in event ? (event.currency ?? null) : null,
      })
      .onConflictDoNothing()
      .returning({ id: s.paymentEvents.id });
    if (inserted.length === 0) return { outcome: "duplicate" };
    const eventRowId = inserted[0].id;
    const setOutcome = (outcome: string) => tx.update(s.paymentEvents).set({ outcome }).where(eq(s.paymentEvents.id, eventRowId));

    if (event.type === "ignored") {
      await setOutcome("ignored");
      return { outcome: "ignored" };
    }

    if (event.type === "refund_succeeded" || event.type === "refund_failed") {
      const [refund] = await tx
        .update(s.refunds)
        .set({ status: event.type === "refund_succeeded" ? "succeeded" : "failed" })
        .where(eq(s.refunds.providerRef, event.refundRef))
        .returning();
      await setOutcome(refund ? "applied" : "unknown_refund");
      if (!refund) return { outcome: "ignored" };
      await addEvent(tx, {
        orderId: refund.orderId,
        note: event.type === "refund_succeeded" ? "Refund confirmed by the payment provider" : "Refund failed at the payment provider",
        actor: `webhook:${provider}`,
        visibleToCustomer: event.type === "refund_succeeded",
      });
      return { outcome: "refund_updated", orderId: refund.orderId, statusChanged: false };
    }

    const pay = event as Extract<WebhookEvent, { type: "payment_succeeded" | "payment_failed" }>;
    if (!orderId) {
      await setOutcome("unknown_order");
      return { outcome: "unknown_order" };
    }
    const [order] = await tx.select().from(s.orders).where(eq(s.orders.id, orderId)).for("update");
    if (!order || order.paymentProvider !== provider) {
      await setOutcome("unknown_order");
      return { outcome: "unknown_order", orderId };
    }

    if (event.type === "payment_failed") {
      if (order.paymentStatus === "paid" || order.status === "cancelled") {
        await setOutcome("no_change");
        return { outcome: "no_change", orderId };
      }
      await setOutcome("applied");
      // Release stock in the same transaction.
      await releaseOrder(tx, order, null);
      await tx.update(s.orders).set({ status: "cancelled", paymentStatus: "failed" }).where(eq(s.orders.id, orderId));
      await addEvent(tx, {
        orderId,
        status: "cancelled",
        paymentStatus: "failed",
        note: "Payment was not completed",
        actor: `webhook:${provider}`,
      });
      return { outcome: "failed", orderId, statusChanged: true };
    }

    // payment_succeeded
    if (order.paymentStatus === "paid") {
      await setOutcome("no_change");
      return { outcome: "no_change", orderId };
    }
    const amountOk = event.amount === order.chargeTotal;
    const currencyOk = (event.currency ?? "").toUpperCase() === order.chargeCurrency.toUpperCase();
    if (!amountOk || !currencyOk) {
      await setOutcome("mismatch");
      await addEvent(tx, {
        orderId,
        note: `Payment amount mismatch: received ${event.amount ?? "?"} ${event.currency ?? "?"}, expected ${order.chargeTotal} ${order.chargeCurrency}. Not marked paid.`,
        actor: `webhook:${provider}`,
        visibleToCustomer: false,
      });
      return { outcome: "mismatch", orderId };
    }
    await setOutcome("applied");
    if (order.status === "cancelled") {
      // Money arrived after the order expired: record it and let the admin refund or reinstate.
      await tx
        .update(s.orders)
        .set({ paymentStatus: "paid", paidAt: new Date(), paymentRef: pay.paymentRef ?? order.paymentRef })
        .where(eq(s.orders.id, orderId));
      await addEvent(tx, {
        orderId,
        paymentStatus: "paid",
        note: "Payment received after the order was cancelled. Refund it or contact the customer.",
        actor: `webhook:${provider}`,
        visibleToCustomer: false,
      });
      return { outcome: "paid_after_cancel", orderId, statusChanged: false };
    }
    const confirm = order.status === "placed";
    await tx
      .update(s.orders)
      .set({
        paymentStatus: "paid",
        paidAt: new Date(),
        paymentRef: pay.paymentRef ?? order.paymentRef,
        ...(confirm ? { status: "confirmed" as const } : {}),
      })
      .where(eq(s.orders.id, orderId));
    await addEvent(tx, {
      orderId,
      status: confirm ? "confirmed" : null,
      paymentStatus: "paid",
      note: "Payment received",
      actor: `webhook:${provider}`,
    });
    return { outcome: "paid", orderId, statusChanged: confirm };
  });
}

/** Unpaid online orders older than the TTL are cancelled so their stock goes back on sale. */
export async function expireStaleOrders(db: DB, ttlMinutes: number) {
  const stale = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(
      and(
        eq(s.orders.status, "placed"),
        sql`${s.orders.paymentStatus} in ('unpaid','pending')`,
        // Offline orders (cash on delivery, manual methods like bank transfer) wait for the admin.
        sql`${s.orders.paymentProvider} <> 'cod' and ${s.orders.paymentProvider} not like 'manual:%'`,
        sql`${s.orders.createdAt} < now() - make_interval(mins => ${ttlMinutes})`,
      ),
    )
    .limit(200);
  const cancelled: string[] = [];
  for (const o of stale) {
    const r = await cancelOrder(db, o.id, { actor: "system", reason: "Payment not completed in time", paymentStatus: "failed" });
    if (r.changed) cancelled.push(o.id);
  }
  return cancelled;
}
