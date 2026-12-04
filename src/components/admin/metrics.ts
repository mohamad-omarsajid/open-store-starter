/**
 * Dashboard numbers and the plain-English sentences that explain them.
 * Pure functions over order rows, so they work the same on the sample data
 * and, later, on rows from the database.
 */
import type { Product } from "@/data/types";
import { money, moneyShort, pct, fmt } from "./format";

const DAY = 86_400_000;

export type MetricOrder = {
  number: string;
  createdAt: string;
  status: string;
  paymentStatus: string;
  paymentProvider: string;
  total: number;
  refunded: number;
  items: { productId: string; name: string; qty: number; lineTotal: number }[];
};

/** An order counts towards sales unless it was cancelled or its payment failed. */
export const counts = (o: MetricOrder) => o.status !== "cancelled" && o.paymentStatus !== "failed";
/** Revenue an order brings in: its total less anything refunded. */
export const revenueOf = (o: MetricOrder) => (counts(o) ? o.total - o.refunded : 0);

type Window = { from: number; to: number };

function inWindow(orders: MetricOrder[], w: Window) {
  return orders.filter((o) => {
    const t = Date.parse(o.createdAt);
    return t >= w.from && t < w.to;
  });
}

/**
 * Visitors in a window. `visits[i]` is the day i visitor count for the
 * `visits.length` days ending today; today's figure covers midnight→now.
 * Partial days are pro-rated.
 */
export function visitsIn(visits: number[], todayStart: number, now: number, w: Window) {
  let total = 0;
  visits.forEach((n, i) => {
    const start = todayStart - (visits.length - 1 - i) * DAY;
    const end = i === visits.length - 1 ? now : start + DAY;
    const overlap = Math.max(0, Math.min(end, w.to) - Math.max(start, w.from));
    if (overlap > 0) total += n * (overlap / (end - start));
  });
  return Math.round(total);
}

type Totals = { revenue: number; orders: number; aov: number; visits: number; conversion: number; failed: number; list: MetricOrder[] };

function totals(orders: MetricOrder[], visits: number): Totals {
  const ok = orders.filter(counts);
  const revenue = ok.reduce((s, o) => s + revenueOf(o), 0);
  return {
    revenue,
    orders: ok.length,
    aov: ok.length ? Math.round(revenue / ok.length) : 0,
    visits,
    conversion: visits ? ok.length / visits : 0,
    failed: orders.filter((o) => o.paymentStatus === "failed").length,
    list: ok,
  };
}

export type Range = "today" | "7d";

export type Kpi = {
  key: "revenue" | "orders" | "aov" | "conversion";
  label: string;
  value: string;
  previous: string;
  /** Relative change, e.g. 0.12 for +12%. null when there is nothing to compare with. */
  change: number | null;
  /** For tone: is this change good, bad or too small to matter? */
  tone: "up" | "down" | "flat";
  explain: string;
};

const FLAT = 0.03;

function rel(cur: number, prev: number) {
  if (!prev) return cur ? null : 0;
  return (cur - prev) / prev;
}

function toneOf(change: number | null): Kpi["tone"] {
  if (change === null) return "up";
  if (Math.abs(change) < FLAT) return "flat";
  return change > 0 ? "up" : "down";
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The product that moved revenue the most, in the direction revenue moved. */
function revenueDriver(cur: MetricOrder[], prev: MetricOrder[], up: boolean) {
  const by = new Map<string, { name: string; cur: number; prev: number; curOrders: number; prevOrders: number }>();
  const add = (list: MetricOrder[], side: "cur" | "prev") => {
    for (const o of list) {
      const seen = new Set<string>();
      for (const i of o.items) {
        const row = by.get(i.productId) ?? { name: i.name, cur: 0, prev: 0, curOrders: 0, prevOrders: 0 };
        row[side] += i.lineTotal;
        if (!seen.has(i.productId)) {
          if (side === "cur") row.curOrders++;
          else row.prevOrders++;
          seen.add(i.productId);
        }
        by.set(i.productId, row);
      }
    }
  };
  add(cur, "cur");
  add(prev, "prev");
  const rows = [...by.values()].map((r) => ({ ...r, delta: r.cur - r.prev }));
  rows.sort((a, b) => (up ? b.delta - a.delta : a.delta - b.delta));
  const top = rows[0];
  if (!top || (up ? top.delta <= 0 : top.delta >= 0)) return null;
  return top;
}

export function computeKpis(
  orders: MetricOrder[],
  visits: number[],
  todayStart: number,
  now: number,
  range: Range,
): { kpis: Kpi[]; compareLabel: string; windowLabel: string } {
  const curW: Window = range === "today" ? { from: todayStart, to: now } : { from: now - 7 * DAY, to: now };
  const prevW: Window = range === "today" ? { from: todayStart - DAY, to: now - DAY } : { from: now - 14 * DAY, to: now - 7 * DAY };
  const cur = totals(inWindow(orders, curW), visitsIn(visits, todayStart, now, curW));
  const prev = totals(inWindow(orders, prevW), visitsIn(visits, todayStart, now, prevW));

  const when = range === "today" ? `yesterday by ${fmt.time(now)}` : "the 7 days before";
  const compareLabel = `vs ${when}`;
  const windowLabel = range === "today" ? `Today so far (to ${fmt.time(now)})` : "Last 7 days";
  const span = range === "today" ? "today" : "this week";

  // Revenue
  const rc = rel(cur.revenue, prev.revenue);
  const rt = toneOf(rc);
  let revenueText: string;
  if (rt === "flat") {
    revenueText = `Revenue is level with ${when}. Nothing unusual is moving sales ${span}.`;
  } else {
    const driver = revenueDriver(cur.list, prev.list, rt === "up");
    const head = `Revenue is ${rt} ${pct(Math.abs(rc ?? 0), 0)} on ${when}`;
    if (driver && rt === "up") {
      revenueText = `${head}, mostly from ${plural(driver.curOrders, "order")} of ${driver.name} (${moneyShort(driver.cur)}).`;
    } else if (driver) {
      revenueText = `${head}, mostly because ${driver.name} sold ${moneyShort(-driver.delta)} less (${plural(driver.curOrders, "order")} vs ${driver.prevOrders}).`;
    } else {
      revenueText = `${head}.`;
    }
  }

  // Orders
  const oc = rel(cur.orders, prev.orders);
  const diff = cur.orders - prev.orders;
  let ordersText: string;
  if (Math.abs(diff) <= 1) {
    ordersText = `${plural(cur.orders, "order")} against ${prev.orders}. A difference of ${Math.abs(diff)} is normal day-to-day noise.`;
  } else if (diff > 0) {
    ordersText = `${diff} more orders than ${when}. More people are getting to the end of checkout.`;
  } else {
    ordersText = `${-diff} fewer orders than ${when}. Check the conversion tile to see whether traffic or checkout is the cause.`;
  }
  if (cur.failed) ordersText += ` ${plural(cur.failed, "payment")} failed and ${cur.failed === 1 ? "is" : "are"} not counted.`;

  // Average order value
  const ac = rel(cur.aov, prev.aov);
  const at = toneOf(ac);
  const aDiff = cur.aov - prev.aov;
  const aovText =
    at === "flat"
      ? `Baskets are about the same size as ${when}, so any change in revenue comes from the number of orders.`
      : at === "up"
        ? `Each order is worth ${money(aDiff)} more on average. Customers are adding more to each basket or buying pricier items.`
        : `Each order is worth ${money(-aDiff)} less on average. Smaller baskets: a bundle or the free-shipping threshold could lift this.`;

  // Conversion
  const cc = cur.conversion && prev.conversion ? (cur.conversion - prev.conversion) / prev.conversion : null;
  const ct = toneOf(cc);
  const convHead = `${pct(cur.conversion)} of ${cur.visits.toLocaleString("en-GB")} visitors placed an order (${pct(prev.conversion)} ${when}).`;
  const convText =
    ct === "flat"
      ? `${convHead} Visitors are buying at the usual rate.`
      : ct === "up"
        ? `${convHead} More visitors are finding what they want.`
        : `${convHead} Fewer visitors are buying${cur.failed ? `, and ${plural(cur.failed, "card payment")} failed` : ""}: check for stock-outs and the checkout.`;

  return {
    compareLabel,
    windowLabel,
    kpis: [
      { key: "revenue", label: "Revenue", value: money(cur.revenue), previous: money(prev.revenue), change: rc, tone: rt, explain: revenueText },
      {
        key: "orders",
        label: "Orders",
        value: String(cur.orders),
        previous: String(prev.orders),
        change: oc,
        tone: Math.abs(diff) <= 1 ? "flat" : toneOf(oc),
        explain: ordersText,
      },
      { key: "aov", label: "Average order value", value: money(cur.aov), previous: money(prev.aov), change: ac, tone: at, explain: aovText },
      { key: "conversion", label: "Conversion rate", value: pct(cur.conversion), previous: pct(prev.conversion), change: cc, tone: ct, explain: convText },
    ],
  };
}

export type DayPoint = { day: number; revenue: number; orders: number; partial: boolean };

/** Revenue per day for the last `days` days, oldest first; the last one is today so far. */
export function dailySeries(orders: MetricOrder[], todayStart: number, days = 14): DayPoint[] {
  return Array.from({ length: days }, (_, i) => {
    const from = todayStart - (days - 1 - i) * DAY;
    const list = inWindow(orders, { from, to: from + DAY }).filter(counts);
    return { day: from, revenue: list.reduce((s, o) => s + revenueOf(o), 0), orders: list.length, partial: i === days - 1 };
  });
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

export type LowStockRow = { productId: string; product: string; variant: string; sku: string; stock: number };

export function lowStock(products: Product[], threshold = 5): LowStockRow[] {
  return products
    .flatMap((p) =>
      p.variants.filter((v) => v.stock <= threshold).map((v) => ({ productId: p.id, product: p.name, variant: v.label, sku: v.sku, stock: v.stock })),
    )
    .sort((a, b) => a.stock - b.stock);
}

/**
 * Link for an alert filter (same shape the backend dashboard sends):
 * { low: "1" } → inventory; anything else → orders list query.
 */
export function filterHref(filter: Record<string, string> | undefined, fallback = "/admin") {
  if (!filter) return fallback;
  if (filter.low) return "/admin/inventory?low=1";
  const q = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
  return `/admin/orders${q ? `?${q}` : ""}`;
}

export type Alert = {
  key: string;
  tone: "alert" | "warn" | "info";
  title: string;
  body: string;
  href: string;
  cta: string;
};

export function buildAlerts(orders: MetricOrder[], low: LowStockRow[]): Alert[] {
  const out: Alert[] = [];
  const failed = orders.filter((o) => o.paymentStatus === "failed" && o.status === "placed");
  const toConfirm = orders.filter((o) => o.status === "placed" && o.paymentStatus !== "failed");
  const toShip = orders.filter((o) => o.status === "confirmed" || o.status === "packed");
  const cash = orders.filter((o) => o.paymentProvider === "cod" && o.status === "delivered" && o.paymentStatus === "unpaid");
  const out0 = low.filter((l) => l.stock === 0);

  if (failed.length)
    out.push({
      key: "failed",
      tone: "alert",
      title: `${plural(failed.length, "payment")} failed`,
      body: `${failed.map((o) => o.number).join(", ")}. The stock is held until the payment window ends; a quick email often rescues the sale.`,
      href: filterHref({ paymentStatus: "failed" }),
      cta: "See failed payments",
    });
  if (out0.length || low.length)
    out.push({
      key: "stock",
      tone: out0.length ? "alert" : "warn",
      title: out0.length
        ? `${plural(out0.length, "variant")} sold out, ${low.length - out0.length} running low`
        : `${plural(low.length, "variant")} running low`,
      body: `${low
        .slice(0, 3)
        .map((l) => `${l.product} (${l.variant}): ${l.stock === 0 ? "none left" : `${l.stock} left`}`)
        .join("; ")}${low.length > 3 ? `; and ${low.length - 3} more` : ""}. Sold-out variants can't be bought, so every day costs sales.`,
      href: filterHref({ low: "1" }),
      cta: "Review stock",
    });
  if (toConfirm.length)
    out.push({
      key: "confirm",
      tone: "warn",
      title: `${plural(toConfirm.length, "new order")} to confirm`,
      body: `Oldest is ${toConfirm.at(-1)!.number}. Customers get an email as soon as you confirm.`,
      href: filterHref({ status: "placed" }),
      cta: "Confirm orders",
    });
  if (toShip.length)
    out.push({
      key: "ship",
      tone: "info",
      title: `${plural(toShip.length, "order")} waiting to be packed or shipped`,
      body: `${toShip.filter((o) => o.status === "confirmed").length} to pack, ${toShip.filter((o) => o.status === "packed").length} packed and ready for the courier. Add the tracking number when you ship so the customer can follow the parcel.`,
      href: filterHref({ status: "confirmed,packed" }),
      cta: "Pack and ship",
    });
  if (cash.length)
    out.push({
      key: "cash",
      tone: "info",
      title: `Cash to record on ${plural(cash.length, "delivered order")}`,
      body: `${money(cash.reduce((s, o) => s + o.total, 0))} collected by couriers but not yet marked as received.`,
      href: filterHref({ provider: "cod", status: "delivered", paymentStatus: "unpaid" }),
      cta: "Mark cash received",
    });
  return out;
}

export type TopProduct = { productId: string; name: string; units: number; revenue: number; orders: number };

/** Best sellers by revenue in a time window. */
export function topProducts(orders: MetricOrder[], from: number, to: number, n = 5): TopProduct[] {
  const by = new Map<string, TopProduct>();
  for (const o of inWindow(orders, { from, to }).filter(counts)) {
    for (const i of o.items) {
      const row = by.get(i.productId) ?? { productId: i.productId, name: i.name, units: 0, revenue: 0, orders: 0 };
      row.units += i.qty;
      row.revenue += i.lineTotal;
      row.orders++;
      by.set(i.productId, row);
    }
  }
  return [...by.values()].sort((a, b) => b.revenue - a.revenue).slice(0, n);
}
