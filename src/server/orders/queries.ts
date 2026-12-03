import { and, asc, desc, eq } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { notFound } from "../errors";
import { statusLabels, type OrderStatus } from "./service";
import { getManualMethod, isManualId, manualLabelFromId } from "../payments/manual";

const timelineSteps: OrderStatus[] = ["placed", "confirmed", "packed", "shipped", "delivered"];

/** What a customer (or the public tracking page) may see about an order. */
export async function orderView(db: DB, order: typeof s.orders.$inferSelect, opts: { includeAddress: boolean }) {
  const manual = isManualId(order.paymentProvider) ? await getManualMethod(db, order.paymentProvider) : null;
  const [items, events] = await Promise.all([
    db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id)).orderBy(asc(s.orderItems.id)),
    db
      .select()
      .from(s.orderEvents)
      .where(and(eq(s.orderEvents.orderId, order.id), eq(s.orderEvents.visibleToCustomer, true)))
      .orderBy(asc(s.orderEvents.createdAt)),
  ]);
  const reached = new Map<OrderStatus, Date>();
  for (const e of events) if (e.status && !reached.has(e.status)) reached.set(e.status, e.createdAt);
  const ended = order.status === "cancelled" || order.status === "refunded";
  return {
    number: order.number,
    status: order.status,
    statusLabel: statusLabels[order.status],
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentProvider,
    /** Owner-defined offline method (bank transfer...): its name, and how to pay (owner view only). */
    paymentMethodName: isManualId(order.paymentProvider) ? (manual?.name ?? manualLabelFromId(order.paymentProvider)) : null,
    paymentInstructions: opts.includeAddress && manual ? manual.instructions : null,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    currency: order.baseCurrency,
    chargeCurrency: order.chargeCurrency,
    chargeTotal: order.chargeTotal,
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    tax: order.tax,
    total: order.total,
    refunded: order.refunded,
    pricesIncludeTax: order.pricesIncludeTax,
    couponCode: order.couponCode,
    shippingMethod: order.shippingMethod,
    courier: order.courier,
    trackingNumber: order.trackingNumber,
    shippingAddress: opts.includeAddress ? order.shippingAddress : { city: order.shippingAddress.city, country: order.shippingAddress.country },
    items: items.map((i) => ({
      productId: i.productId,
      name: i.name,
      variantLabel: i.variantLabel,
      qty: i.qty,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      discount: i.discount,
    })),
    /** Fixed steps for a progress bar; `at` is null until reached. */
    steps: ended
      ? [...timelineSteps.filter((st) => reached.has(st)), order.status].map((st) => ({ status: st, label: statusLabels[st], at: reached.get(st) ?? null }))
      : timelineSteps.map((st) => ({ status: st, label: statusLabels[st], at: reached.get(st) ?? null })),
    /** Every customer-visible event, oldest first. */
    timeline: events.map((e) => ({
      status: e.status,
      label: e.status ? statusLabels[e.status] : null,
      paymentStatus: e.paymentStatus,
      note: e.note,
      at: e.createdAt,
    })),
  };
}

export async function listMyOrders(db: DB, userId: string) {
  const list = await db
    .select({
      number: s.orders.number,
      status: s.orders.status,
      paymentStatus: s.orders.paymentStatus,
      total: s.orders.total,
      currency: s.orders.baseCurrency,
      createdAt: s.orders.createdAt,
    })
    .from(s.orders)
    .where(eq(s.orders.userId, userId))
    .orderBy(desc(s.orders.createdAt))
    .limit(100);
  return list.map((o) => ({ ...o, statusLabel: statusLabels[o.status] }));
}

export async function getMyOrder(db: DB, userId: string, number: string) {
  const order = await db.query.orders.findFirst({ where: and(eq(s.orders.number, number), eq(s.orders.userId, userId)) });
  if (!order) throw notFound("Order not found");
  return orderView(db, order, { includeAddress: true });
}

/** Public tracking: order number + the email used. Same answer for "wrong email" and "no such order". */
export async function trackOrder(db: DB, number: string, email: string) {
  const order = await db.query.orders.findFirst({ where: eq(s.orders.number, number.trim().toUpperCase()) });
  if (!order || order.email.toLowerCase() !== email.trim().toLowerCase()) throw notFound("We couldn't find an order with that number and email");
  return orderView(db, order, { includeAddress: false });
}
