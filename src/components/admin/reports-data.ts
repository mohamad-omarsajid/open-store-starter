/**
 * Reports: one view model for live data (backend report()) and the sample
 * data, plus the plain-English line that explains each chart.
 */
import { categories as configCategories } from "@/config/store";
import { products } from "@/data/seed";
import { PREVIEW_NOW, PREVIEW_TODAY_START, couponSaving, previewAbandoned, previewOrders, previewVisits } from "@/data/admin-preview";
import { counts, revenueOf, visitsIn } from "./metrics";
import { money, moneyShort } from "./format";

const DAY = 86_400_000;

export type Totals = { revenue: number; orders: number; aov: number; visitors: number; conversion: number; customers: number };

export type ReportData = {
  from: number;
  to: number;
  compare: boolean;
  totals: Totals;
  previousTotals: Totals | null;
  salesOverTime: { day: string; orders: number; revenue: number }[];
  previousSalesOverTime: { day: string; orders: number; revenue: number }[];
  topProducts: { product_id: string; name: string; units: number; revenue: number }[];
  topCategories: { category_id: string | null; label: string; units: number; revenue: number }[];
  revenueByPaymentMethod: { method: string; orders: number; revenue: number }[];
  couponImpact: { coupons: { code: string; orders: number; discount: number; revenue: number; aov: number }[]; aovWithoutCoupon: number };
  repeatVsNew: { new_customers: number; repeat_customers: number; new_revenue: number; repeat_revenue: number };
  abandonedCarts: { carts: number; value: number; signedInCarts: number; signedInValue: number; guestCarts: number; guestValue: number };
};

export type ReportKind = "sales" | "products" | "categories" | "payments" | "coupons" | "customers";

// ---------------------------------------------------------------- preview

const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

function inRange(from: number, to: number) {
  return previewOrders.filter((o) => {
    const t = Date.parse(o.createdAt);
    return t >= from && t < to && counts(o);
  });
}

function totalsFor(from: number, to: number): Totals {
  const list = inRange(from, to);
  const revenue = list.reduce((n, o) => n + revenueOf(o), 0);
  const visitors = visitsIn(previewVisits, PREVIEW_TODAY_START, Date.parse(PREVIEW_NOW), { from, to });
  return {
    revenue,
    orders: list.length,
    aov: list.length ? Math.round(revenue / list.length) : 0,
    visitors,
    conversion: visitors ? Math.round((list.length / visitors) * 10000) / 100 : 0,
    customers: new Set(list.map((o) => o.customerId ?? o.email)).size,
  };
}

function series(from: number, to: number) {
  const out: ReportData["salesOverTime"] = [];
  for (let d = Math.floor(from / DAY) * DAY; d < to; d += DAY) {
    const list = inRange(Math.max(d, from), Math.min(d + DAY, to));
    out.push({ day: isoDay(d), orders: list.length, revenue: list.reduce((n, o) => n + revenueOf(o), 0) });
  }
  return out;
}

export function previewReport(from: number, to: number, compare: boolean): ReportData {
  const len = to - from;
  const list = inRange(from, to);
  const catOf = (pid: string) => products.find((p) => p.id === pid)?.category ?? null;

  const byProduct = new Map<string, { product_id: string; name: string; units: number; revenue: number }>();
  const byCat = new Map<string, { category_id: string | null; label: string; units: number; revenue: number }>();
  for (const o of list)
    for (const i of o.items) {
      const p = byProduct.get(i.productId) ?? { product_id: i.productId, name: i.name, units: 0, revenue: 0 };
      p.units += i.qty;
      p.revenue += i.lineTotal;
      byProduct.set(i.productId, p);
      const cid = catOf(i.productId);
      const c = byCat.get(cid ?? "-") ?? {
        category_id: cid,
        label: configCategories.find((x) => x.id === cid)?.label ?? "Uncategorised",
        units: 0,
        revenue: 0,
      };
      c.units += i.qty;
      c.revenue += i.lineTotal;
      byCat.set(cid ?? "-", c);
    }

  const byMethod = new Map<string, { method: string; orders: number; revenue: number }>();
  for (const o of list) {
    const m = byMethod.get(o.paymentProvider) ?? { method: o.paymentProvider, orders: 0, revenue: 0 };
    m.orders++;
    m.revenue += revenueOf(o);
    byMethod.set(o.paymentProvider, m);
  }

  const byCoupon = new Map<string, { code: string; orders: number; discount: number; revenue: number; total: number }>();
  for (const o of list.filter((x) => x.couponCode)) {
    const c = byCoupon.get(o.couponCode!) ?? { code: o.couponCode!, orders: 0, discount: 0, revenue: 0, total: 0 };
    c.orders++;
    c.discount += couponSaving(o);
    c.revenue += revenueOf(o);
    c.total += o.total;
    byCoupon.set(o.couponCode!, c);
  }
  const noCoupon = list.filter((o) => !o.couponCode);

  const earlier = new Set(previewOrders.filter((o) => counts(o) && Date.parse(o.createdAt) < from).map((o) => o.customerId ?? o.email));
  const buyers = new Map<string, number>();
  for (const o of list) buyers.set(o.customerId ?? o.email, (buyers.get(o.customerId ?? o.email) ?? 0) + revenueOf(o));
  const rvn = { new_customers: 0, repeat_customers: 0, new_revenue: 0, repeat_revenue: 0 };
  for (const [who, rev] of buyers) {
    if (earlier.has(who)) {
      rvn.repeat_customers++;
      rvn.repeat_revenue += rev;
    } else {
      rvn.new_customers++;
      rvn.new_revenue += rev;
    }
  }

  let carts = 0;
  let value = 0;
  previewAbandoned.forEach((a, i) => {
    const start = PREVIEW_TODAY_START - (previewAbandoned.length - 1 - i) * DAY;
    if (start >= Math.floor(from / DAY) * DAY && start < to) {
      carts += a.carts;
      value += a.value;
    }
  });

  return {
    from,
    to,
    compare,
    totals: totalsFor(from, to),
    previousTotals: compare ? totalsFor(from - len, from) : null,
    salesOverTime: series(from, to),
    previousSalesOverTime: compare ? series(from - len, from) : [],
    topProducts: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    topCategories: [...byCat.values()].sort((a, b) => b.revenue - a.revenue),
    revenueByPaymentMethod: [...byMethod.values()].sort((a, b) => b.revenue - a.revenue),
    couponImpact: {
      coupons: [...byCoupon.values()]
        .sort((a, b) => b.orders - a.orders)
        .map((c) => ({ code: c.code, orders: c.orders, discount: c.discount, revenue: c.revenue, aov: Math.round(c.total / c.orders) })),
      aovWithoutCoupon: noCoupon.length ? Math.round(noCoupon.reduce((n, o) => n + o.total, 0) / noCoupon.length) : 0,
    },
    repeatVsNew: rvn,
    // Sample split: about 2 in 5 carts belong to signed-in shoppers.
    abandonedCarts: {
      carts,
      value,
      signedInCarts: Math.round(carts * 0.4),
      signedInValue: Math.round(value * 0.42),
      guestCarts: carts - Math.round(carts * 0.4),
      guestValue: value - Math.round(value * 0.42),
    },
  };
}

// ---------------------------------------------------------- explanations

const methodLabel: Record<string, string> = { stripe: "Card (Stripe)", paypal: "PayPal", cod: "Cash on delivery" };
export const paymentMethodLabel = (m: string) => methodLabel[m] ?? m;

function change(cur: number, prev: number) {
  if (!prev) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

/** One plain-English line per chart. */
export function explain(r: ReportData) {
  const t = r.totals;
  const p = r.previousTotals;

  let sales: string;
  if (!t.orders) sales = "No orders in this period.";
  else {
    const best = r.salesOverTime.reduce((b, d) => (d.revenue > b.revenue ? d : b), r.salesOverTime[0]);
    const c = p ? change(t.revenue, p.revenue) : null;
    const head =
      c === null
        ? `${money(t.revenue)} from ${t.orders} orders.`
        : c === 0
          ? `${money(t.revenue)}, level with the previous period.`
          : `${money(t.revenue)}, ${c > 0 ? "up" : "down"} ${Math.abs(c)}% on the previous period (${money(p!.revenue)}).`;
    const why =
      p && c
        ? Math.sign(t.orders - p.orders) === Math.sign(c) && t.orders !== p.orders
          ? ` Mostly ${t.orders > p.orders ? "more" : "fewer"} orders (${t.orders} vs ${p.orders}).`
          : ` Order count is similar; each order is worth ${t.aov > p.aov ? "more" : "less"} (${money(t.aov)} vs ${money(p.aov)}).`
        : "";
    sales = `${head}${why} Best day: ${new Date(`${best.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} (${moneyShort(best.revenue)}).`;
  }

  const top = r.topProducts[0];
  const topSum = r.topProducts.reduce((n, x) => n + x.revenue, 0);
  const products = top
    ? `${top.name} leads with ${top.units} sold (${moneyShort(top.revenue)}), ${Math.round((top.revenue / Math.max(1, topSum)) * 100)}% of the top-10 revenue. Keep it in stock.`
    : "Nothing sold in this period.";

  const cat = r.topCategories[0];
  const catSum = r.topCategories.reduce((n, x) => n + x.revenue, 0);
  const categories = cat
    ? `${cat.label} brings in ${Math.round((cat.revenue / Math.max(1, catSum)) * 100)}% of sales${r.topCategories[1] ? `, then ${r.topCategories[1].label}` : ""}.`
    : "Nothing sold in this period.";

  const m = r.revenueByPaymentMethod;
  const mSum = m.reduce((n, x) => n + x.revenue, 0);
  const cod = m.find((x) => x.method === "cod");
  const payments = m[0]
    ? `${paymentMethodLabel(m[0].method)} takes ${Math.round((m[0].revenue / Math.max(1, mSum)) * 100)}% of revenue.${cod ? ` Cash on delivery is ${Math.round((cod.revenue / Math.max(1, mSum)) * 100)}%: that money arrives only once couriers hand it over.` : ""}`
    : "No payments in this period.";

  const ci = r.couponImpact;
  const cOrders = ci.coupons.reduce((n, c) => n + c.orders, 0);
  const cDiscount = ci.coupons.reduce((n, c) => n + c.discount, 0);
  const cAov = cOrders ? Math.round(ci.coupons.reduce((n, c) => n + c.aov * c.orders, 0) / cOrders) : 0;
  const coupons = cOrders
    ? `${Math.round((cOrders / Math.max(1, t.orders)) * 100)}% of orders used a coupon, giving away ${money(cDiscount)}. Coupon orders average ${money(cAov)} vs ${money(ci.aovWithoutCoupon)} without, so ${cAov >= ci.aovWithoutCoupon ? "coupons are not shrinking baskets" : "coupon buyers spend less per order"}.`
    : "No coupons were used in this period.";

  const rv = r.repeatVsNew;
  const buyers = rv.new_customers + rv.repeat_customers;
  const customers = buyers
    ? `${Math.round((rv.repeat_customers / buyers) * 100)}% of buyers had ordered before, and they brought in ${money(rv.repeat_revenue)} (${Math.round((rv.repeat_revenue / Math.max(1, rv.repeat_revenue + rv.new_revenue)) * 100)}% of revenue). ${rv.new_customers} ${rv.new_customers === 1 ? "buyer was" : "buyers were"} new.`
    : "No buyers in this period.";

  const ab = r.abandonedCarts;
  const abandoned = ab.carts
    ? `${ab.carts} carts worth ${money(ab.value)} were left without ordering: ${ab.signedInCarts} by signed-in shoppers you could email, ${ab.guestCarts} by guests. If a tenth came back, that would be about ${moneyShort(ab.value / 10)}.`
    : "No abandoned carts in this period.";

  return { sales, products, categories, payments, coupons, customers, abandoned };
}

/** CSV rows per section (preview export; live mode downloads the backend export). */
export function csvRows(r: ReportData, kind: ReportKind): Record<string, string | number>[] {
  const m = (n: number) => (n / 100).toFixed(2);
  switch (kind) {
    case "sales":
      return r.salesOverTime.map((x) => ({ day: x.day, orders: x.orders, revenue: m(x.revenue) }));
    case "products":
      return r.topProducts.map((x) => ({ product_id: x.product_id, name: x.name, units: x.units, revenue: m(x.revenue) }));
    case "categories":
      return r.topCategories.map((x) => ({ category: x.label, units: x.units, revenue: m(x.revenue) }));
    case "payments":
      return r.revenueByPaymentMethod.map((x) => ({ method: x.method, orders: x.orders, revenue: m(x.revenue) }));
    case "coupons":
      return r.couponImpact.coupons.map((x) => ({ code: x.code, orders: x.orders, discount: m(x.discount), revenue: m(x.revenue), aov: m(x.aov) }));
    case "customers":
      return [
        { type: "new", customers: r.repeatVsNew.new_customers, revenue: m(r.repeatVsNew.new_revenue) },
        { type: "repeat", customers: r.repeatVsNew.repeat_customers, revenue: m(r.repeatVsNew.repeat_revenue) },
      ];
  }
}
