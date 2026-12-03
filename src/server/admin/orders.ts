import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { AppError, conflict, notFound } from "../errors";
import { addEvent, nextStatuses, statusLabels } from "../orders/service";
import { getPlugin, isOfflineProvider } from "../payments/plugins";
import { isManualId, manualLabelFromId } from "../payments/manual";
import { paymentContext } from "../payments/config";
import { paymentOrder } from "../checkout/service";
import { esc, formatMoney } from "../email/templates";
import { getSetting } from "../settings";

export type OrderListQuery = {
  status?: string;
  paymentStatus?: string;
  provider?: string;
  search?: string;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
};

export async function listOrders(db: DB, q: OrderListQuery) {
  const statuses = q.status?.split(",").filter((x) => (s.orderStatus.enumValues as readonly string[]).includes(x)) as
    (typeof s.orderStatus.enumValues)[number][] | undefined;
  const pays = q.paymentStatus?.split(",").filter((x) => (s.paymentStatus.enumValues as readonly string[]).includes(x)) as
    (typeof s.paymentStatus.enumValues)[number][] | undefined;
  const cond = and(
    statuses?.length ? inArray(s.orders.status, statuses) : undefined,
    pays?.length ? inArray(s.orders.paymentStatus, pays) : undefined,
    q.provider ? eq(s.orders.paymentProvider, q.provider) : undefined,
    q.search
      ? or(ilike(s.orders.number, `%${q.search}%`), ilike(s.orders.email, `%${q.search}%`), sql`${s.orders.shippingAddress}->>'name' ilike ${`%${q.search}%`}`)
      : undefined,
    q.from ? gte(s.orders.createdAt, q.from) : undefined,
    q.to ? lte(s.orders.createdAt, q.to) : undefined,
  );
  const [items, [{ total }]] = await Promise.all([
    db
      .select({
        id: s.orders.id,
        number: s.orders.number,
        email: s.orders.email,
        name: sql<string>`${s.orders.shippingAddress}->>'name'`,
        country: sql<string>`${s.orders.shippingAddress}->>'country'`,
        status: s.orders.status,
        paymentStatus: s.orders.paymentStatus,
        paymentProvider: s.orders.paymentProvider,
        total: s.orders.total,
        currency: s.orders.baseCurrency,
        itemCount: sql<number>`(select coalesce(sum(qty),0)::int from order_items i where i.order_id = "orders"."id")`,
        createdAt: s.orders.createdAt,
      })
      .from(s.orders)
      .where(cond)
      .orderBy(desc(s.orders.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(s.orders)
      .where(cond),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function getOrderDetail(db: DB, id: string) {
  const order = await db.query.orders.findFirst({ where: eq(s.orders.id, id) });
  if (!order) throw notFound("Order not found");
  const [items, events, refunds, customer] = await Promise.all([
    db.select().from(s.orderItems).where(eq(s.orderItems.orderId, id)),
    db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, id)).orderBy(asc(s.orderEvents.createdAt)),
    db.select().from(s.refunds).where(eq(s.refunds.orderId, id)).orderBy(asc(s.refunds.createdAt)),
    order.userId ? db.query.user.findFirst({ where: eq(s.user.id, order.userId) }) : Promise.resolve(undefined),
  ]);
  return {
    ...order,
    statusLabel: statusLabels[order.status],
    allowedNext: nextStatuses[order.status],
    canRefund: (order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded") && order.refunded < order.total,
    canMarkPaid: isOfflineProvider(order.paymentProvider) && order.paymentStatus !== "paid" && order.status !== "cancelled",
    items,
    events,
    refunds,
    customer: customer ? { id: customer.id, name: customer.name, email: customer.email, blocked: customer.blocked } : null,
  };
}

/**
 * Full or partial refund. Online orders are refunded through the payment plugin;
 * cash on delivery refunds are recorded as paid back by hand.
 * `amount` is in base-currency minor units.
 */
export async function refundOrder(
  db: DB,
  orderId: string,
  input: { amount?: number; reason?: string; restock?: boolean },
  actor: { userId: string; email: string },
) {
  const target = await db.query.orders.findFirst({ where: eq(s.orders.id, orderId) });
  if (!target) throw notFound("Order not found");
  const plugin = getPlugin(target.paymentProvider);
  if (plugin?.kind === "online" && !plugin.refund) {
    throw new AppError("refund_unsupported", `${plugin.name} refunds must be made in its dashboard`, 400);
  }

  const { order, refund, chargeAmount, full } = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(s.orders).where(eq(s.orders.id, orderId)).for("update");
    if (!order) throw notFound("Order not found");
    if (order.paymentStatus !== "paid" && order.paymentStatus !== "partially_refunded") {
      throw conflict("not_paid", "Only paid orders can be refunded");
    }
    const remaining = order.total - order.refunded;
    const amount = input.amount ?? remaining;
    if (amount <= 0 || amount > remaining)
      throw new AppError("bad_amount", `Refund must be between 0.01 and ${formatMoney(remaining, order.baseCurrency)}`, 400);
    const full = amount === remaining;
    const [{ charged }] = await tx
      .select({ charged: sql<number>`coalesce(sum(${s.refunds.chargeAmount}),0)::int` })
      .from(s.refunds)
      .where(and(eq(s.refunds.orderId, orderId), sql`${s.refunds.status} <> 'failed'`));
    const chargeAmount = full ? order.chargeTotal - charged : Math.min(Math.round(amount * order.fxRate), order.chargeTotal - charged);
    const [refund] = await tx
      .insert(s.refunds)
      .values({ orderId, amount, chargeAmount, reason: input.reason ?? null, restock: Boolean(input.restock), actorUserId: actor.userId })
      .returning();
    await tx
      .update(s.orders)
      .set({ refunded: order.refunded + amount })
      .where(eq(s.orders.id, orderId));
    return { order, refund, chargeAmount, full };
  });

  let status: "pending" | "succeeded" | "failed" = "succeeded";
  let providerRef: string | null = null;
  if (plugin?.kind === "online") {
    try {
      const ctx = await paymentContext(db, plugin);
      const r = await plugin.refund!(
        { order: paymentOrder(order, ctx.storeName), amount: chargeAmount, reason: input.reason, idempotencyKey: `refund-${refund.id}` },
        ctx,
      );
      status = r.status;
      providerRef = r.ref;
    } catch (err) {
      console.error("[refund] provider error", err);
      status = "failed";
    }
  }

  if (status === "failed") {
    // Give the reserved amount back (committed), then report the failure.
    await db.transaction(async (tx) => {
      await tx.update(s.refunds).set({ status, providerRef }).where(eq(s.refunds.id, refund.id));
      await tx
        .update(s.orders)
        .set({ refunded: sql`${s.orders.refunded} - ${refund.amount}` })
        .where(eq(s.orders.id, orderId));
      await addEvent(tx, { orderId, note: "Refund failed at the payment provider", actor: `admin:${actor.email}`, visibleToCustomer: false });
    });
    throw new AppError("refund_failed", "The payment provider refused the refund. Nothing was refunded.", 502);
  }

  return db.transaction(async (tx) => {
    await tx.update(s.refunds).set({ status, providerRef }).where(eq(s.refunds.id, refund.id));
    const paymentStatus = full ? ("refunded" as const) : ("partially_refunded" as const);
    const becomesRefunded = full && order.status !== "cancelled";
    await tx
      .update(s.orders)
      .set({ paymentStatus, ...(becomesRefunded ? { status: "refunded" as const } : {}) })
      .where(eq(s.orders.id, orderId));
    await addEvent(tx, {
      orderId,
      status: becomesRefunded ? "refunded" : null,
      paymentStatus,
      note: `Refund of ${formatMoney(refund.amount, order.baseCurrency)}${input.reason ? `: ${input.reason}` : ""}`,
      actor: `admin:${actor.email}`,
    });
    // A cancelled order's stock already went back when it was cancelled.
    if (input.restock && full && order.status !== "cancelled") {
      const items = await tx.select().from(s.orderItems).where(eq(s.orderItems.orderId, orderId));
      for (const i of items) {
        if (!i.variantId) continue;
        const [v] = await tx
          .update(s.variants)
          .set({ stock: sql`${s.variants.stock} + ${i.qty}` })
          .where(eq(s.variants.id, i.variantId))
          .returning({ stock: s.variants.stock });
        if (v)
          await tx
            .insert(s.stockMovements)
            .values({ variantId: i.variantId, delta: i.qty, stockAfter: v.stock, reason: "return", orderId, actorUserId: actor.userId });
      }
    }
    return { refundId: refund.id, status, amount: refund.amount, chargeAmount, paymentStatus };
  });
}

async function printable(db: DB, id: string) {
  const detail = await getOrderDetail(db, id);
  const store = await getSetting(db, "store");
  return { detail, store };
}

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font:14px/1.45 system-ui,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}
table{width:100%;border-collapse:collapse;margin-top:16px}th,td{text-align:left;padding:6px 4px;border-bottom:1px solid #ddd}
td.n,th.n{text-align:right}h1{font-size:22px;margin:0}.muted{color:#555}.row{display:flex;justify-content:space-between;gap:24px}
@media print{body{margin:0}button{display:none}}</style></head><body>
<button onclick="print()" style="float:right">Print</button>${body}</body></html>`;
}

function addressHtml(a: s.AddressJson) {
  return [a.name, a.line1, a.line2, a.city, a.region, a.postcode, a.country, a.phone]
    .filter(Boolean)
    .map((x) => esc(String(x)))
    .join("<br>");
}

export async function invoiceHtml(db: DB, id: string) {
  const { detail: o, store } = await printable(db, id);
  const m = (n: number) => esc(formatMoney(n, o.baseCurrency));
  const rows = o.items
    .map(
      (i) =>
        `<tr><td>${esc(i.name)}<div class="muted">${esc(i.variantLabel)} · ${esc(i.sku)}</div></td><td class="n">${i.qty}</td><td class="n">${m(i.unitPrice)}</td><td class="n">${m(i.lineTotal)}</td></tr>`,
    )
    .join("");
  return page(
    `Invoice ${o.number}`,
    `<div class="row"><div><h1>${esc(store.name)}</h1><div class="muted">${esc(store.address).replace(/\n/g, "<br>")}<br>${esc(store.supportEmail)}</div></div>
<div><h1>Invoice</h1><div>${esc(o.number)}<br>${esc(o.createdAt.toISOString().slice(0, 10))}</div></div></div>
<div class="row" style="margin-top:20px"><div><strong>Bill to</strong><br>${addressHtml(o.shippingAddress)}<br>${esc(o.email)}</div>
<div><strong>Payment</strong><br>${esc(isManualId(o.paymentProvider) ? manualLabelFromId(o.paymentProvider) : (getPlugin(o.paymentProvider)?.name ?? o.paymentProvider))} · ${esc(o.paymentStatus)}</div></div>
<table><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Total</th></tr></thead><tbody>${rows}</tbody></table>
<table><tbody><tr><td>Subtotal</td><td class="n">${m(o.subtotal)}</td></tr>
${o.discount ? `<tr><td>Discount${o.couponCode ? ` (${esc(o.couponCode)})` : ""}</td><td class="n">-${m(o.discount)}</td></tr>` : ""}
<tr><td>Delivery (${esc(o.shippingMethod)})</td><td class="n">${m(o.shipping)}</td></tr>
<tr><td>${o.pricesIncludeTax ? "Includes tax" : "Tax"}</td><td class="n">${m(o.tax)}</td></tr>
<tr><th>Total</th><th class="n">${m(o.total)}</th></tr>
${o.chargeCurrency !== o.baseCurrency ? `<tr><td>Charged</td><td class="n">${esc(formatMoney(o.chargeTotal, o.chargeCurrency))}</td></tr>` : ""}
${o.refunded ? `<tr><td>Refunded</td><td class="n">-${m(o.refunded)}</td></tr>` : ""}</tbody></table>`,
  );
}

export async function packingSlipHtml(db: DB, id: string) {
  const { detail: o, store } = await printable(db, id);
  const rows = o.items
    .map((i) => `<tr><td>☐</td><td>${esc(i.name)}<div class="muted">${esc(i.variantLabel)}</div></td><td>${esc(i.sku)}</td><td class="n">${i.qty}</td></tr>`)
    .join("");
  return page(
    `Packing slip ${o.number}`,
    `<div class="row"><h1>${esc(store.name)}</h1><div><strong>Packing slip</strong><br>${esc(o.number)}</div></div>
<div style="margin-top:16px"><strong>Ship to</strong><br>${addressHtml(o.shippingAddress)}</div>
<p><strong>Delivery:</strong> ${esc(o.shippingMethod)} · ${(o.weightGrams / 1000).toFixed(2)} kg${o.customerNote ? `<br><strong>Note:</strong> ${esc(o.customerNote)}` : ""}</p>
<table><thead><tr><th></th><th>Item</th><th>SKU</th><th class="n">Qty</th></tr></thead><tbody>${rows}</tbody></table>`,
  );
}
