import { sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import { rows } from "@/db/types";
import { formatMoney } from "../email/templates";
import { getSettings } from "../settings";

/**
 * Dashboard and reports. Every number comes with the previous period and a
 * sentence that says what changed and why it matters (BRD: explain, don't dump).
 *
 * "Counted" orders = not cancelled. Revenue = order totals minus refunds,
 * in base-currency minor units.
 */

export type Range = { from: Date; to: Date };

const COUNTED = sql`o.status <> 'cancelled'`;

function pct(cur: number, prev: number) {
  if (prev === 0) return cur === 0 ? 0 : null; // null = "new" (no base to compare)
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

export type Metric = {
  key: string;
  label: string;
  value: number;
  previous: number;
  changePct: number | null;
  trend: "up" | "down" | "flat";
  format: "money" | "count" | "percent";
  explanation: string;
};

function trendOf(cur: number, prev: number): Metric["trend"] {
  if (cur === prev) return "flat";
  return cur > prev ? "up" : "down";
}

async function periodTotals(db: DB, r: Range) {
  const [o] = rows<{ orders: number; revenue: number; customers: number }>(
    await db.execute(sql`
      select count(*)::int as orders, coalesce(sum(o.total - o.refunded),0)::int as revenue,
             count(distinct coalesce(o.user_id, o.email))::int as customers
      from orders o where ${COUNTED} and o.created_at >= ${r.from} and o.created_at < ${r.to}`),
  );
  const [v] = rows<{ visitors: number }>(
    await db.execute(sql`
      select count(*)::int as visitors from site_visits
      where day >= ${r.from.toISOString().slice(0, 10)} and day <= ${new Date(r.to.getTime() - 1).toISOString().slice(0, 10)}`),
  );
  const aov = o.orders ? Math.round(o.revenue / o.orders) : 0;
  const conversion = v.visitors ? Math.round((o.orders / v.visitors) * 10000) / 100 : 0;
  return { ...o, aov, visitors: v.visitors, conversion };
}

function describe(label: string, cur: number, prev: number, fmt: (n: number) => string, periodWord: string, why?: string) {
  const change = pct(cur, prev);
  if (cur === prev) return `${label} is level with ${periodWord} (${fmt(cur)}).`;
  if (change === null) return `${label} is ${fmt(cur)}; there was nothing ${periodWord} to compare with.`;
  const dir = cur > prev ? "up" : "down";
  return `${label} is ${dir} ${Math.abs(change)}% on ${periodWord} (${fmt(cur)} vs ${fmt(prev)}).${why ? ` ${why}` : ""}`;
}

export function compareMetrics(cur: Awaited<ReturnType<typeof periodTotals>>, prev: typeof cur, currency: string, periodWord: string): Metric[] {
  const money = (n: number) => formatMoney(n, currency);
  const count = (n: number) => String(n);
  const percent = (n: number) => `${n}%`;

  let revenueWhy = "";
  if (cur.revenue !== prev.revenue) {
    const ordersMove = cur.orders - prev.orders;
    const aovMove = cur.aov - prev.aov;
    if (ordersMove !== 0 && Math.sign(ordersMove) === Math.sign(cur.revenue - prev.revenue)) {
      revenueWhy = `Mostly because of ${Math.abs(ordersMove)} ${ordersMove > 0 ? "more" : "fewer"} orders.`;
    } else if (aovMove !== 0) {
      revenueWhy = `Order count is similar; each order is worth ${aovMove > 0 ? "more" : "less"} on average.`;
    }
  }
  const conversionWhy =
    cur.visitors && prev.visitors && cur.visitors !== prev.visitors
      ? `${cur.visitors} visitors vs ${prev.visitors}. ${cur.conversion < prev.conversion ? "More people are leaving without buying: check stock, prices and delivery costs." : ""}`.trim()
      : cur.visitors === 0
        ? "No visits recorded yet: the storefront must call /api/visit for this to work."
        : "";

  const m = (key: string, label: string, value: number, previous: number, format: Metric["format"], f: (n: number) => string, why?: string): Metric => ({
    key,
    label,
    value,
    previous,
    changePct: pct(value, previous),
    trend: trendOf(value, previous),
    format,
    explanation: describe(label, value, previous, f, periodWord, why),
  });
  return [
    m("revenue", "Revenue", cur.revenue, prev.revenue, "money", money, revenueWhy),
    m("orders", "Orders", cur.orders, prev.orders, "count", count),
    m(
      "aov",
      "Average order value",
      cur.aov,
      prev.aov,
      "money",
      money,
      cur.aov < prev.aov ? "Customers are buying fewer or cheaper items per order." : undefined,
    ),
    m("conversion", "Conversion rate", cur.conversion, prev.conversion, "percent", percent, conversionWhy),
  ];
}

async function bounds(db: DB, tz: string) {
  const [b] = rows<{ today: Date; yesterday: Date; week: Date; last_week: Date; now: Date }>(
    await db.execute(sql`
      select (date_trunc('day', now() at time zone ${tz}) at time zone ${tz}) as today,
             (date_trunc('day', now() at time zone ${tz}) at time zone ${tz}) - interval '1 day' as yesterday,
             (date_trunc('week', now() at time zone ${tz}) at time zone ${tz}) as week,
             (date_trunc('week', now() at time zone ${tz}) at time zone ${tz}) - interval '7 days' as last_week,
             now() as now`),
  );
  const d = (x: Date) => new Date(x);
  const now = d(b.now);
  const elapsedToday = now.getTime() - d(b.today).getTime();
  const elapsedWeek = now.getTime() - d(b.week).getTime();
  return {
    today: { from: d(b.today), to: now },
    // Same time yesterday, so a morning isn't compared with a whole day.
    yesterday: { from: d(b.yesterday), to: new Date(d(b.yesterday).getTime() + elapsedToday) },
    week: { from: d(b.week), to: now },
    lastWeek: { from: d(b.last_week), to: new Date(d(b.last_week).getTime() + elapsedWeek) },
  };
}

export async function dashboard(db: DB) {
  const cfg = await getSettings(db, ["currency", "store", "security"]);
  const tz = process.env.STORE_TIMEZONE || "UTC";
  const b = await bounds(db, tz);
  const [t, y, w, lw] = await Promise.all([periodTotals(db, b.today), periodTotals(db, b.yesterday), periodTotals(db, b.week), periodTotals(db, b.lastWeek)]);

  const lowStock = rows<{ variant_id: string; sku: string; product: string; label: string; stock: number; threshold: number }>(
    await db.execute(sql`
      select v.id as variant_id, v.sku, p.name as product, v.label, v.stock, v.low_stock_threshold as threshold
      from variants v join products p on p.id = v.product_id
      where not v.archived and p.status = 'active' and v.stock <= v.low_stock_threshold
      order by v.stock asc, p.name limit 20`),
  );
  const [pending] = rows<{ waiting: number; unpaid_cod: number; oldest: Date | null }>(
    await db.execute(sql`
      select count(*) filter (where o.status in ('placed','confirmed','packed'))::int as waiting,
             count(*) filter (where o.payment_provider = 'cod' and o.status = 'delivered' and o.payment_status <> 'paid')::int as unpaid_cod,
             min(o.created_at) filter (where o.status in ('placed','confirmed','packed')) as oldest
      from orders o where o.status not in ('cancelled','refunded')`),
  );
  const [failed] = rows<{ failed: number; mismatches: number }>(
    await db.execute(sql`
      select (select count(*)::int from orders where payment_status = 'failed' and updated_at > now() - interval '24 hours') as failed,
             (select count(*)::int from payment_events where outcome = 'mismatch' and created_at > now() - interval '7 days') as mismatches`),
  );

  const alerts: { level: "warning" | "danger" | "info"; key: string; message: string; count?: number; filter?: Record<string, string> }[] = [];
  // `filter` = query for the matching admin list: orders (GET orders?...) or, for low_stock, inventory (GET inventory?low=1).
  if (lowStock.length)
    alerts.push({
      level: lowStock.some((l) => l.stock === 0) ? "danger" : "warning",
      key: "low_stock",
      filter: { low: "1" },
      count: lowStock.length,
      message: `${lowStock.length} variant${lowStock.length === 1 ? " is" : "s are"} at or below the low-stock level${lowStock.some((l) => l.stock === 0) ? ", some already sold out" : ""}. Restock before you lose sales.`,
    });
  if (pending.waiting)
    alerts.push({
      level: pending.oldest && Date.now() - new Date(pending.oldest).getTime() > 48 * 3600_000 ? "danger" : "warning",
      key: "pending_orders",
      filter: { status: "placed,confirmed,packed" },
      count: pending.waiting,
      message: `${pending.waiting} order${pending.waiting === 1 ? " is" : "s are"} waiting to be shipped. Customers notice delays after 2 days.`,
    });
  if (pending.unpaid_cod)
    alerts.push({
      level: "warning",
      key: "cod_unpaid",
      filter: { provider: "cod", status: "delivered", paymentStatus: "unpaid" },
      count: pending.unpaid_cod,
      message: `${pending.unpaid_cod} delivered cash-on-delivery order(s) not marked paid yet.`,
    });
  if (failed.failed)
    alerts.push({
      level: "info",
      key: "failed_payments",
      filter: { paymentStatus: "failed" },
      count: failed.failed,
      message: `${failed.failed} payment(s) failed in the last 24 hours. A few is normal; many may mean a gateway problem.`,
    });
  if (failed.mismatches)
    alerts.push({
      level: "danger",
      key: "payment_mismatch",
      count: failed.mismatches,
      message: "A payment arrived with the wrong amount and was not accepted. Check the order timeline.",
    });
  if (!cfg.security.adminTotpRequired)
    alerts.push({ level: "danger", key: "2fa_off", message: "Two-factor sign-in for the admin is off. Turn it back on in Settings." });

  return {
    currency: cfg.currency.base,
    timezone: tz,
    today: compareMetrics(t, y, cfg.currency.base, "the same time yesterday"),
    week: compareMetrics(w, lw, cfg.currency.base, "the same point last week"),
    alerts,
    lowStock,
  };
}

// ---------------------------------------------------------------------------
// Reports with a date range and "compare to previous period"
// ---------------------------------------------------------------------------

export function previousRange(r: Range): Range {
  const len = r.to.getTime() - r.from.getTime();
  return { from: new Date(r.from.getTime() - len), to: new Date(r.from) };
}

async function salesOverTime(db: DB, r: Range) {
  return rows<{ day: string; orders: number; revenue: number }>(
    await db.execute(sql`
      select to_char(d, 'YYYY-MM-DD') as day,
        coalesce((select count(*)::int from orders o where ${COUNTED} and o.created_at >= d and o.created_at < d + interval '1 day'), 0) as orders,
        coalesce((select sum(o.total - o.refunded)::int from orders o where ${COUNTED} and o.created_at >= d and o.created_at < d + interval '1 day'), 0) as revenue
      from generate_series(date_trunc('day', ${r.from}::timestamptz), ${r.to}::timestamptz - interval '1 second', interval '1 day') d
      order by d`),
  );
}

async function topProducts(db: DB, r: Range, limit = 10) {
  return rows<{ product_id: string; name: string; units: number; revenue: number }>(
    await db.execute(sql`
      select i.product_id, max(i.name) as name, sum(i.qty)::int as units, sum(i.line_total - i.discount)::int as revenue
      from order_items i join orders o on o.id = i.order_id
      where ${COUNTED} and o.created_at >= ${r.from} and o.created_at < ${r.to}
      group by i.product_id order by revenue desc limit ${limit}`),
  );
}

async function topCategories(db: DB, r: Range) {
  return rows<{ category_id: string | null; label: string; units: number; revenue: number }>(
    await db.execute(sql`
      select i.category_id, coalesce(c.label, 'Uncategorised') as label, sum(i.qty)::int as units, sum(i.line_total - i.discount)::int as revenue
      from order_items i join orders o on o.id = i.order_id left join categories c on c.id = i.category_id
      where ${COUNTED} and o.created_at >= ${r.from} and o.created_at < ${r.to}
      group by i.category_id, c.label order by revenue desc`),
  );
}

async function byPaymentMethod(db: DB, r: Range) {
  return rows<{ method: string; orders: number; revenue: number }>(
    await db.execute(sql`
      select o.payment_provider as method, count(*)::int as orders, sum(o.total - o.refunded)::int as revenue
      from orders o where ${COUNTED} and o.created_at >= ${r.from} and o.created_at < ${r.to}
      group by o.payment_provider order by revenue desc`),
  );
}

async function couponImpact(db: DB, r: Range) {
  const list = rows<{ code: string; orders: number; discount: number; revenue: number; aov: number }>(
    await db.execute(sql`
      select o.coupon_code as code, count(*)::int as orders, sum(o.discount)::int as discount,
             sum(o.total - o.refunded)::int as revenue, (avg(o.total))::int as aov
      from orders o where ${COUNTED} and o.coupon_code is not null and o.created_at >= ${r.from} and o.created_at < ${r.to}
      group by o.coupon_code order by orders desc`),
  );
  const [base] = rows<{ aov: number | null }>(
    await db.execute(
      sql`select (avg(o.total))::int as aov from orders o where ${COUNTED} and o.coupon_code is null and o.created_at >= ${r.from} and o.created_at < ${r.to}`,
    ),
  );
  return { coupons: list, aovWithoutCoupon: base?.aov ?? 0 };
}

async function repeatVsNew(db: DB, r: Range) {
  const [x] = rows<{ new_customers: number; repeat_customers: number; new_revenue: number; repeat_revenue: number }>(
    await db.execute(sql`
      with buyers as (
        select coalesce(o.user_id, o.email) as who, sum(o.total - o.refunded) as revenue
        from orders o where ${COUNTED} and o.created_at >= ${r.from} and o.created_at < ${r.to} group by 1
      ), earlier as (
        select distinct coalesce(o.user_id, o.email) as who from orders o where ${COUNTED} and o.created_at < ${r.from}
      )
      select count(*) filter (where e.who is null)::int as new_customers,
             count(*) filter (where e.who is not null)::int as repeat_customers,
             coalesce(sum(b.revenue) filter (where e.who is null),0)::int as new_revenue,
             coalesce(sum(b.revenue) filter (where e.who is not null),0)::int as repeat_revenue
      from buyers b left join earlier e on e.who = b.who`),
  );
  return x;
}

/**
 * Carts left for over an hour without an order: signed-in carts (server cart) plus guest carts
 * (anonymous snapshots from /api/cart/quote; once the guest signs in their account cart counts instead).
 */
async function abandonedCarts(db: DB, r: Range) {
  const [signed] = rows<{ carts: number; value: number }>(
    await db.execute(sql`
      select count(distinct c.id)::int as carts, coalesce(sum(i.qty * v.price),0)::int as value
      from carts c join cart_items i on i.cart_id = c.id join variants v on v.id = i.variant_id
      where c.updated_at >= ${r.from} and c.updated_at < ${r.to} and c.updated_at < now() - interval '1 hour'
        and not exists (select 1 from orders o where o.user_id = c.user_id and o.created_at >= c.updated_at)`),
  );
  const [guest] = rows<{ carts: number; value: number }>(
    await db.execute(sql`
      select count(*)::int as carts, coalesce(sum(subtotal),0)::int as value from guest_carts
      where updated_at >= ${r.from} and updated_at < ${r.to} and updated_at < now() - interval '1 hour'
        and subtotal > 0 and converted_order_id is null and user_id is null`),
  );
  return {
    carts: signed.carts + guest.carts,
    value: signed.value + guest.value,
    signedInCarts: signed.carts,
    signedInValue: signed.value,
    guestCarts: guest.carts,
    guestValue: guest.value,
  };
}

export async function report(db: DB, r: Range, opts: { compare: boolean }) {
  const { currency } = await getSettings(db, ["currency"]);
  const prev = previousRange(r);
  const money = (n: number) => formatMoney(n, currency.base);
  const [cur, before] = await Promise.all([periodTotals(db, r), opts.compare ? periodTotals(db, prev) : Promise.resolve(null)]);
  const [series, prevSeries, products, categories, methods, coupons, customers, abandoned] = await Promise.all([
    salesOverTime(db, r),
    opts.compare ? salesOverTime(db, prev) : Promise.resolve([]),
    topProducts(db, r),
    topCategories(db, r),
    byPaymentMethod(db, r),
    couponImpact(db, r),
    repeatVsNew(db, r),
    abandonedCarts(db, r),
  ]);

  const summary: string[] = [];
  if (before) summary.push(...compareMetrics(cur, before, currency.base, "the previous period").map((m) => m.explanation));
  if (products[0]) summary.push(`Best seller: ${products[0].name} with ${products[0].units} sold (${money(products[0].revenue)}).`);
  if (categories[0] && cur.revenue)
    summary.push(`${categories[0].label} brings in ${Math.round((categories[0].revenue / Math.max(1, cur.revenue)) * 100)}% of revenue.`);
  const couponOrders = coupons.coupons.reduce((n, c) => n + c.orders, 0);
  if (couponOrders && cur.orders)
    summary.push(
      `${Math.round((couponOrders / cur.orders) * 100)}% of orders used a coupon, giving away ${money(coupons.coupons.reduce((n, c) => n + c.discount, 0))}.`,
    );
  const totalCustomers = customers.new_customers + customers.repeat_customers;
  if (totalCustomers)
    summary.push(
      `${Math.round((customers.repeat_customers / totalCustomers) * 100)}% of buyers came back for another order; repeat customers spent ${money(customers.repeat_revenue)}.`,
    );
  if (abandoned.carts)
    summary.push(
      `${abandoned.carts} carts were left without an order (${abandoned.guestCarts} from guests, ${abandoned.signedInCarts} signed in), worth ${money(abandoned.value)}.`,
    );

  return {
    range: { from: r.from, to: r.to },
    previousRange: opts.compare ? prev : null,
    currency: currency.base,
    totals: cur,
    previousTotals: before,
    summary,
    salesOverTime: series,
    previousSalesOverTime: prevSeries,
    topProducts: products,
    topCategories: categories,
    revenueByPaymentMethod: methods,
    couponImpact: coupons,
    repeatVsNew: customers,
    abandonedCarts: abandoned,
  };
}

export type ReportKind = "sales" | "products" | "categories" | "payments" | "coupons" | "customers";

/** Flat rows for CSV export of one report section. */
export async function reportRows(db: DB, kind: ReportKind, r: Range): Promise<Record<string, unknown>[]> {
  const m = (n: number) => (n / 100).toFixed(2);
  switch (kind) {
    case "sales":
      return (await salesOverTime(db, r)).map((x) => ({ day: x.day, orders: x.orders, revenue: m(x.revenue) }));
    case "products":
      return (await topProducts(db, r, 1000)).map((x) => ({ product_id: x.product_id, name: x.name, units: x.units, revenue: m(x.revenue) }));
    case "categories":
      return (await topCategories(db, r)).map((x) => ({ category: x.label, units: x.units, revenue: m(x.revenue) }));
    case "payments":
      return (await byPaymentMethod(db, r)).map((x) => ({ method: x.method, orders: x.orders, revenue: m(x.revenue) }));
    case "coupons":
      return (await couponImpact(db, r)).coupons.map((x) => ({
        code: x.code,
        orders: x.orders,
        discount: m(x.discount),
        revenue: m(x.revenue),
        aov: m(x.aov),
      }));
    case "customers": {
      const x = await repeatVsNew(db, r);
      return [
        { type: "new", customers: x.new_customers, revenue: m(x.new_revenue) },
        { type: "repeat", customers: x.repeat_customers, revenue: m(x.repeat_revenue) },
      ];
    }
  }
}
