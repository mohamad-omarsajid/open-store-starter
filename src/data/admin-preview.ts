/**
 * Sample data for the admin panel while no database is connected.
 *
 * Everything here is generated deterministically from a fixed "now" and a
 * seeded random generator, so the dashboard, the orders list and the customer
 * list always agree with each other (the dashboard totals are computed from
 * these same orders, never typed by hand).
 *
 * Products and variants come from the storefront seed (src/data/seed.ts).
 * Shapes mirror the database rows (src/db/schema.ts) so swapping in real
 * queries later is a type-level change, not a rewrite.
 */
import type { AddressJson } from "@/db/schema";
import type { OrderStatus, PaymentStatus } from "@/server/orders/service";
import { store } from "@/config/store";
import { products } from "./seed";

/** The fixed moment the sample data is "as of" (Monday, UK time = UTC in winter). */
export const PREVIEW_NOW = "2026-11-30T15:40:00.000Z";
const NOW = Date.parse(PREVIEW_NOW);
const DAY = 86_400_000;
/** Midnight at the start of the preview "today". */
export const PREVIEW_TODAY_START = Math.floor(NOW / DAY) * DAY;

export type PaymentProviderId = "stripe" | "paypal" | "cod";

export type PreviewOrderItem = {
  productId: string;
  variantId: string;
  name: string;
  variantLabel: string;
  sku: string;
  unitPrice: number;
  qty: number;
  lineTotal: number;
};

export type PreviewOrderEvent = {
  status: OrderStatus | null;
  paymentStatus: PaymentStatus | null;
  note: string | null;
  actor: string;
  at: string;
};

export type PreviewOrder = {
  id: string;
  number: string;
  createdAt: string;
  customerId: string | null;
  name: string;
  email: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProvider: PaymentProviderId;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  refunded: number;
  couponCode: string | null;
  shippingMethod: string;
  courier: string | null;
  trackingNumber: string | null;
  customerNote: string | null;
  shippingAddress: AddressJson;
  items: PreviewOrderItem[];
  events: PreviewOrderEvent[];
};

export type PreviewCustomer = {
  id: string;
  name: string;
  email: string;
  city: string;
  country: string;
  joinedAt: string;
  blocked: boolean;
};

// ---------------------------------------------------------------------------
// Seeded random numbers (mulberry32): same output on every run
// ---------------------------------------------------------------------------

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(10421);
const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

const people: [string, string, string, string, string][] = [
  // name, email, city, postcode, country
  ["Hannah Moore", "hannah.moore@example.com", "Leeds", "LS6 2AB", "GB"],
  ["Bilal Ahmed", "bilal.ahmed@example.com", "Manchester", "M14 5RT", "GB"],
  ["Priya Shah", "priya.shah@example.com", "London", "E8 3PL", "GB"],
  ["Tom Gallagher", "tom.g@example.com", "Bristol", "BS6 7EX", "GB"],
  ["Ayesha Khan", "ayesha.k@example.com", "Lahore", "54000", "PK"],
  ["Pete Walsh", "pete.walsh@example.com", "Glasgow", "G12 8QQ", "GB"],
  ["Mei Lin", "mei.lin@example.com", "Edinburgh", "EH9 1JS", "GB"],
  ["Daniel Okafor", "dan.okafor@example.com", "Birmingham", "B15 2TT", "GB"],
  ["Sofia Rossi", "sofia.rossi@example.com", "Brighton", "BN1 4GH", "GB"],
  ["Usman Tariq", "usman.tariq@example.com", "Karachi", "75500", "PK"],
  ["Grace Evans", "grace.evans@example.com", "Cardiff", "CF10 3AT", "GB"],
  ["Jamie Reid", "jamie.reid@example.com", "Newcastle", "NE1 7RU", "GB"],
  ["Laura Bennett", "laura.b@example.com", "Oxford", "OX4 1DQ", "GB"],
  ["Omar Haddad", "omar.haddad@example.com", "Sheffield", "S10 2TN", "GB"],
  ["Chloe Martin", "chloe.martin@example.com", "York", "YO1 7HH", "GB"],
  ["Ravi Patel", "ravi.patel@example.com", "Leicester", "LE1 6RP", "GB"],
];

export const previewCustomers: PreviewCustomer[] = people.map(([name, email, city, , country], i) => ({
  id: `c${i + 1}`,
  name,
  email,
  city,
  country,
  joinedAt: new Date(NOW - (40 + i * 23) * DAY).toISOString(),
  // One blocked account so the block state is visible in the list.
  blocked: i === 13,
}));

const streets = ["Oak Road", "Mill Lane", "Station Street", "Victoria Avenue", "Church Walk", "Park Terrace", "Canal Side", "High Street"];

function addressFor(i: number): AddressJson {
  const [name, , city, postcode, country] = people[i];
  return {
    name,
    line1: `${(i * 7) % 90 + 3} ${streets[i % streets.length]}`,
    line2: i % 4 === 0 ? `Flat ${(i % 9) + 1}` : null,
    city,
    region: null,
    postcode,
    country,
    phone: country === "PK" ? `+92 300 55${(1000 + i * 37).toString().slice(0, 4)}` : `07700 900${(100 + i * 13).toString().slice(0, 3)}`,
  };
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/** Products weighted by how often they sell (popular items appear more). */
const weighted = products.flatMap((p) => Array.from({ length: Math.max(1, Math.round(p.popularity / 20)) }, () => p));

/** Orders per day for the 15 days ending today (index 14 = today, until PREVIEW_NOW). */
const perDay = [5, 6, 4, 7, 6, 8, 9, 6, 7, 6, 8, 7, 9, 8, 7];

/** Visitors per full day, same indexing. Today's number is the count so far. */
export const previewVisits = [298, 312, 276, 340, 331, 402, 445, 318, 336, 301, 352, 338, 431, 418, 249];

const couriers = ["Royal Mail", "DPD", "Evri"];

/** Minimum basket for the FREESHIP coupon (see previewCoupons). */
const FREESHIP_MIN = 2000;

function tracking(courier: string, n: number) {
  const digits = (n * 7919).toString().padStart(8, "0").slice(0, 8);
  if (courier === "Royal Mail") return `RM${digits}GB`;
  if (courier === "DPD") return `15501${digits}`;
  return `H00A${digits}`;
}

/** Status a sample order has reached, by its age. A few end cancelled or refunded. */
function targetStatus(ageDays: number, roll: number): OrderStatus {
  if (ageDays >= 4) return roll < 0.05 ? "cancelled" : roll < 0.08 ? "refunded" : "delivered";
  if (ageDays >= 2) return roll < 0.5 ? "delivered" : "shipped";
  if (ageDays >= 1) return roll < 0.35 ? "shipped" : roll < 0.75 ? "packed" : "confirmed";
  return roll < 0.55 ? "placed" : "confirmed";
}

const flow: OrderStatus[] = ["placed", "confirmed", "packed", "shipped", "delivered"];
const stepDelayHours: Record<string, number> = { confirmed: 1.5, packed: 16, shipped: 26, delivered: 70 };

function buildOrders(): PreviewOrder[] {
  const out: PreviewOrder[] = [];
  let seq = 0;
  for (let d = 0; d < perDay.length; d++) {
    const dayStart = PREVIEW_TODAY_START - (perDay.length - 1 - d) * DAY;
    const isToday = d === perDay.length - 1;
    const times: number[] = [];
    for (let k = 0; k < perDay[d]; k++) {
      const lastHour = isToday ? 15 : 22;
      let t = dayStart + between(7, lastHour) * 3_600_000 + between(0, 59) * 60_000;
      if (t >= NOW) t = NOW - between(5, 50) * 60_000;
      times.push(t);
    }
    times.sort((a, b) => a - b);

    for (const t of times) {
      seq++;
      const ageDays = (NOW - t) / DAY;
      const custIdx = rand() < 0.15 ? -1 : Math.floor(Math.pow(rand(), 1.6) * people.length);
      const guestIdx = custIdx === -1 ? between(0, people.length - 1) : custIdx;
      const addr = addressFor(guestIdx);
      const pk = addr.country === "PK";

      // Lines
      const lineCount = rand() < 0.6 ? 1 : rand() < 0.75 ? 2 : 3;
      const items: PreviewOrderItem[] = [];
      for (let l = 0; l < lineCount; l++) {
        const p = pick(weighted);
        const v = pick(p.variants);
        if (items.some((x) => x.variantId === v.id)) continue;
        const qty = p.category === "tshirts" ? between(1, 3) : 1;
        items.push({
          productId: p.id,
          variantId: v.id,
          name: p.name,
          variantLabel: `${p.optionName}: ${v.label}`,
          sku: v.sku,
          unitPrice: v.price,
          qty,
          lineTotal: v.price * qty,
        });
      }
      const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
      // Same single roll as before, so the rest of the sample data doesn't shift.
      const roll = rand();
      const coupon = roll < 0.12 ? "WELCOME10" : roll < 0.18 && subtotal >= FREESHIP_MIN ? "FREESHIP" : null;
      const discount = coupon === "WELCOME10" ? Math.round(subtotal * 0.1) : 0;
      const shipping = coupon === "FREESHIP" || subtotal - discount >= store.freeShippingOver ? 0 : store.flatShipping;
      const total = subtotal - discount + shipping;
      // UK prices include 20% VAT: the tax line is the VAT share of the total.
      const tax = Math.round(total - total / 1.2);

      const provider: PaymentProviderId = pk ? (rand() < 0.7 ? "cod" : "stripe") : rand() < 0.12 ? "cod" : rand() < 0.7 ? "stripe" : "paypal";

      let status = targetStatus(ageDays, rand());
      let paymentStatus: PaymentStatus = provider === "cod" ? "unpaid" : "paid";
      let refunded = 0;
      const events: PreviewOrderEvent[] = [{ status: "placed", paymentStatus: null, note: null, actor: "customer", at: new Date(t).toISOString() }];

      // Card payment that failed: stays "placed", unpaid stock is released by the timer later.
      const failed = provider !== "cod" && ageDays < 2 && seq % 11 === 0;
      if (failed) {
        status = "placed";
        paymentStatus = "failed";
        events.push({
          status: null,
          paymentStatus: "failed",
          note: provider === "stripe" ? "Card declined by the bank (insufficient funds)" : "PayPal payment was not completed",
          actor: `webhook:${provider}`,
          at: new Date(t + 2 * 60_000).toISOString(),
        });
      } else if (provider !== "cod") {
        events.push({ status: null, paymentStatus: "paid", note: null, actor: `webhook:${provider}`, at: new Date(t + 60_000).toISOString() });
      }

      let courier: string | null = null;
      let trackingNumber: string | null = null;
      if (!failed) {
        const end = status === "cancelled" ? 1 : status === "refunded" ? 4 : flow.indexOf(status);
        for (let s = 1; s <= end; s++) {
          const st = flow[s];
          const at = t + stepDelayHours[st] * 3_600_000 + between(0, 90) * 60_000;
          if (at >= NOW) {
            status = flow[s - 1];
            break;
          }
          const ev: PreviewOrderEvent = { status: st, paymentStatus: null, note: null, actor: "admin", at: new Date(at).toISOString() };
          if (st === "shipped") {
            courier = pk ? "TCS" : pick(couriers);
            trackingNumber = tracking(courier, seq + 4000);
            ev.note = `${courier} ${trackingNumber}`;
          }
          if (st === "delivered") {
            ev.actor = "system";
            if (provider === "cod" && seq % 5 !== 0) {
              paymentStatus = "paid";
              ev.paymentStatus = "paid";
              ev.note = "Cash collected by courier";
            }
          }
          events.push(ev);
        }
        const last = events.at(-1)!;
        if (status === "cancelled") {
          const at = Math.min(t + 5 * 3_600_000, NOW - 60_000);
          events.push({ status: "cancelled", paymentStatus: provider === "cod" ? null : "refunded", note: "Customer asked to cancel", actor: "admin", at: new Date(at).toISOString() });
          if (provider !== "cod") {
            paymentStatus = "refunded";
            refunded = total;
          }
        } else if (status === "refunded") {
          const at = Date.parse(last.at) + 2 * DAY;
          if (at < NOW) {
            events.push({ status: "refunded", paymentStatus: "refunded", note: "Returned: arrived damaged", actor: "admin", at: new Date(at).toISOString() });
            paymentStatus = "refunded";
            refunded = total;
          } else status = "delivered";
        }
      }
      if (status === "delivered" && provider === "cod" && paymentStatus === "unpaid") {
        // left unpaid on purpose: "Mark cash received" needs doing
      }

      const customer = custIdx === -1 ? null : previewCustomers[custIdx];
      out.push({
        id: `o${seq}`,
        number: "",
        createdAt: new Date(t).toISOString(),
        customerId: customer?.id ?? null,
        name: people[guestIdx][0],
        email: people[guestIdx][1],
        status,
        paymentStatus,
        paymentProvider: provider,
        subtotal,
        discount,
        shipping,
        tax,
        total,
        refunded,
        couponCode: coupon,
        shippingMethod: shipping === 0 ? "Free standard delivery" : "Standard delivery",
        courier,
        trackingNumber,
        customerNote: seq % 9 === 0 ? "Please leave with the neighbour at no. 12 if I'm out." : null,
        shippingAddress: addr,
        items,
        events,
      });
    }
  }
  // Number so the newest order is KSK-10421.
  const first = 10421 - out.length + 1;
  out.forEach((o, i) => (o.number = `KSK-${first + i}`));
  return out.reverse(); // newest first
}

/** All sample orders, newest first. */
export const previewOrders: PreviewOrder[] = buildOrders();

export function getPreviewOrder(number: string) {
  return previewOrders.find((o) => o.number.toLowerCase() === number.toLowerCase());
}

// ---------------------------------------------------------------------------
// Settings and payment gateways (shapes follow src/server/settings.ts and
// providerAdminView() in src/server/payments/config.ts)
// ---------------------------------------------------------------------------

export type PreviewProviderField = {
  key: string;
  label: string;
  type: "text" | "secret" | "number" | "boolean" | "select" | "countries";
  required: boolean;
  options?: string[];
  help?: string;
  env?: string;
  /** Never set for secrets. */
  value?: unknown;
  /** Secrets only: "••••" + last 4 characters. */
  hint: string | null;
  set: boolean;
  source: "admin" | "env" | null;
};

export type PreviewProvider = {
  id: PaymentProviderId;
  name: string;
  description: string;
  enabled: boolean;
  fields: PreviewProviderField[];
  missing: string[];
};

export const previewProviders: PreviewProvider[] = [
  {
    id: "stripe",
    name: "Stripe",
    description: "Cards, Apple Pay and Google Pay.",
    enabled: true,
    fields: [
      { key: "publishableKey", label: "Publishable key", type: "text", required: true, env: "STRIPE_PUBLISHABLE_KEY", value: "pk_test_51Nx…", hint: null, set: true, source: "env" },
      { key: "secretKey", label: "Secret key", type: "secret", required: true, env: "STRIPE_SECRET_KEY", help: "Starts with sk_live_ or sk_test_", hint: "••••4f2a", set: true, source: "env" },
      { key: "webhookSecret", label: "Webhook signing secret", type: "secret", required: true, env: "STRIPE_WEBHOOK_SECRET", help: "Starts with whsec_", hint: "••••9c1e", set: true, source: "admin" },
    ],
    missing: [],
  },
  {
    id: "paypal",
    name: "PayPal",
    description: "PayPal balance and Pay Later.",
    enabled: true,
    fields: [
      { key: "mode", label: "Mode", type: "select", options: ["sandbox", "live"], required: true, env: "PAYPAL_MODE", value: "sandbox", hint: null, set: true, source: "admin" },
      { key: "clientId", label: "Client ID", type: "text", required: true, env: "PAYPAL_CLIENT_ID", value: "AbX3…sandbox", hint: null, set: true, source: "admin" },
      { key: "clientSecret", label: "Client secret", type: "secret", required: true, env: "PAYPAL_CLIENT_SECRET", hint: "••••77d0", set: true, source: "admin" },
      { key: "webhookId", label: "Webhook ID", type: "text", required: false, env: "PAYPAL_WEBHOOK_ID", value: null, hint: null, set: false, source: null },
    ],
    missing: [],
  },
  {
    id: "cod",
    name: "Cash on delivery",
    description: "The courier collects cash when the parcel arrives.",
    enabled: true,
    fields: [
      { key: "countries", label: "Allowed countries", type: "countries", required: false, help: "ISO codes, e.g. GB, PK. Empty = every country you ship to.", value: ["GB", "PK"], hint: null, set: true, source: "admin" },
      { key: "maxOrder", label: "Maximum order value (pence)", type: "number", required: false, help: "0 = no limit", value: store.codMaxOrder, hint: null, set: true, source: "admin" },
      { key: "instructions", label: "Instructions shown at checkout", type: "text", required: false, value: "Please have the exact amount ready.", hint: null, set: true, source: "admin" },
    ],
    missing: [],
  },
];

/** Two-factor status as totpStatus() in src/server/auth/admin.ts returns it. */
export const previewTotp = {
  enabled: true,
  required: true,
  verifiedAt: new Date(NOW - 6 * 60_000).toISOString(),
  backupCodesLeft: 6,
};

// ---------------------------------------------------------------------------
// Inventory: stock history per variant, derived from the sample orders so it
// agrees with them. Current stock = the storefront seed's stock.
// ---------------------------------------------------------------------------

export type StockReason = "seed" | "order" | "order_cancelled" | "restock" | "adjustment" | "import" | "return";

export type PreviewStockMove = {
  id: string;
  delta: number;
  stockAfter: number;
  reason: StockReason;
  note: string | null;
  orderNumber: string | null;
  by: string | null;
  at: string;
};

const OWNER = "owner@example.com";

/** Per-variant low-stock levels that differ from the default of 5. */
export const previewThresholds: Record<string, number> = { "p1-m": 20, "p1-l": 8, "p16-s": 10 };

export function previewStockHistory(variantId: string): PreviewStockMove[] {
  const variant = products.flatMap((p) => p.variants).find((v) => v.id === variantId);
  if (!variant) return [];
  // Sales (and cancellations) from the sample orders.
  const moves: Omit<PreviewStockMove, "stockAfter">[] = [];
  for (const o of previewOrders) {
    if (o.paymentStatus === "failed") continue;
    const line = o.items.find((i) => i.variantId === variantId);
    if (!line) continue;
    const cancel = o.events.find((e) => e.status === "cancelled");
    if (cancel) moves.push({ id: `${o.id}-c`, delta: line.qty, reason: "order_cancelled", note: null, orderNumber: o.number, by: OWNER, at: cancel.at });
    moves.push({ id: `${o.id}-s`, delta: -line.qty, reason: "order", note: null, orderNumber: o.number, by: null, at: o.createdAt });
  }
  const sold = moves.reduce((n, m) => n - m.delta, 0);
  // A restock nine days ago, big enough that stock never went below zero.
  moves.push({
    id: `${variantId}-r`,
    delta: Math.max(24, sold + 6),
    reason: "restock",
    note: "Delivery from supplier",
    orderNumber: null,
    by: OWNER,
    at: new Date(NOW - 9 * DAY - 5 * 3_600_000).toISOString(),
  });
  if (variantId === "p8-m" || variantId === "p14-s") {
    moves.push({ id: `${variantId}-a`, delta: -2, reason: "adjustment", note: "Damaged in the stockroom", orderNumber: null, by: OWNER, at: new Date(NOW - 4 * DAY).toISOString() });
  }
  moves.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  // Walk back from today's stock to fill in "stock after" for each change.
  let after = variant.stock;
  const out: PreviewStockMove[] = moves.map((m) => {
    const row = { ...m, stockAfter: after };
    after -= m.delta;
    return row;
  });
  out.push({ id: `${variantId}-seed`, delta: Math.max(0, after), stockAfter: Math.max(0, after), reason: "seed", note: "Opening stock", orderNumber: null, by: null, at: new Date(NOW - 40 * DAY).toISOString() });
  return out;
}

// ---------------------------------------------------------------------------
// Coupons (stats computed from the sample orders that used them)
// ---------------------------------------------------------------------------

export type PreviewCoupon = {
  id: string;
  code: string;
  description: string | null;
  type: "percent" | "fixed" | "free_shipping";
  value: number;
  minSubtotal: number;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  productIds: string[];
  categoryIds: string[];
  active: boolean;
  createdAt: string;
  redemptions: number;
  discountGiven: number;
  revenue: number;
  customers: number;
};

/** What a coupon gave away on one order (free shipping = the delivery charge saved). */
export function couponSaving(o: PreviewOrder) {
  if (o.couponCode === "FREESHIP") return o.subtotal >= store.freeShippingOver ? 0 : store.flatShipping;
  return o.discount;
}

function couponStats(code: string) {
  const used = previewOrders.filter((o) => o.couponCode === code && o.status !== "cancelled" && o.paymentStatus !== "failed");
  return {
    redemptions: used.length,
    discountGiven: used.reduce((n, o) => n + couponSaving(o), 0),
    revenue: used.reduce((n, o) => n + o.total - o.refunded, 0),
    customers: new Set(used.map((o) => o.customerId ?? o.email)).size,
  };
}

const daysFromNow = (n: number) => new Date(NOW + n * DAY).toISOString();

export const previewCoupons: PreviewCoupon[] = [
  {
    id: "cp1", code: "WELCOME10", description: "10% off for new customers", type: "percent", value: 10, minSubtotal: 0,
    startsAt: daysFromNow(-60), endsAt: null, usageLimit: null, perCustomerLimit: null, productIds: [], categoryIds: [], active: true,
    createdAt: daysFromNow(-60), ...couponStats("WELCOME10"),
  },
  {
    id: "cp2", code: "FREESHIP", description: "Free delivery on orders over £20", type: "free_shipping", value: 0, minSubtotal: FREESHIP_MIN,
    startsAt: daysFromNow(-20), endsAt: daysFromNow(10), usageLimit: 500, perCustomerLimit: 2, productIds: [], categoryIds: [], active: true,
    createdAt: daysFromNow(-20), ...couponStats("FREESHIP"),
  },
  {
    id: "cp3", code: "COATS15", description: "15% off jackets and coats", type: "percent", value: 15, minSubtotal: 5000,
    startsAt: daysFromNow(4), endsAt: daysFromNow(11), usageLimit: 200, perCustomerLimit: 1, productIds: [], categoryIds: ["outerwear"], active: true,
    createdAt: daysFromNow(-2), ...couponStats("COATS15"),
  },
  {
    id: "cp4", code: "TEE5", description: "£5 off the Heavyweight Crew Tee", type: "fixed", value: 500, minSubtotal: 0,
    startsAt: null, endsAt: daysFromNow(-30), usageLimit: 100, perCustomerLimit: 1, productIds: ["p2"], categoryIds: [], active: false,
    createdAt: daysFromNow(-90), ...couponStats("MUG5"),
  },
];

// ---------------------------------------------------------------------------
// Reviews: the seed reviews (live on the store) plus a few waiting or hidden
// ---------------------------------------------------------------------------

export type PreviewReview = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  status: "pending" | "approved" | "hidden";
  adminReply: string | null;
  adminReplyAt: string | null;
  verified: boolean;
  /** Customer photos (our own uploads). */
  photos: string[];
  createdAt: string;
};

const extraReviews: Omit<PreviewReview, "productName" | "productSlug">[] = [
  {
    id: "rv-p1", productId: "p5", authorName: "Grace E.", rating: 2, title: "Runs a size small",
    body: "Lovely denim, but it's tight across the shoulders. I'd go one size up.",
    status: "pending", adminReply: null, adminReplyAt: null, verified: true, photos: [], createdAt: daysFromNow(-1),
  },
  {
    id: "rv-p2", productId: "p15", authorName: "Daniel O.", rating: 5, title: "Great colour",
    body: "The indigo is deep and even, and it looks better in person than in the photos.",
    status: "pending", adminReply: null, adminReplyAt: null, verified: true,
    photos: ["https://images.unsplash.com/photo-1576995853123-5a10305d93c0", "https://images.unsplash.com/photo-1542272604-787c3835535d"],
    createdAt: daysFromNow(-0.2),
  },
  {
    id: "rv-p3", productId: "p13", authorName: "Laura B.", rating: 1, title: "Loose thread on arrival",
    body: "The tie on the blouse had a pulled thread when it arrived. Packaging looked fine from outside.",
    status: "pending", adminReply: null, adminReplyAt: null, verified: true, photos: [], createdAt: daysFromNow(-2),
  },
  {
    id: "rv-h1", productId: "p9", authorName: "deals4u", rating: 5, title: "Best price",
    body: "Cheap hoodies at my site, link in bio!!!",
    status: "hidden", adminReply: null, adminReplyAt: null, verified: false, photos: [], createdAt: daysFromNow(-6),
  },
];

export const previewReviews: PreviewReview[] = [
  ...extraReviews.map((r) => {
    const p = products.find((x) => x.id === r.productId)!;
    return { ...r, productName: p.name, productSlug: p.slug };
  }),
  ...products.flatMap((p) =>
    p.reviews.map((r) => ({
      id: r.id,
      productId: p.id,
      productName: p.name,
      productSlug: p.slug,
      authorName: r.author,
      rating: r.rating,
      title: r.title,
      body: r.body,
      status: "approved" as const,
      adminReply: r.id === "r2" ? "Thank you! Glad the fit works for you." : null,
      adminReplyAt: r.id === "r2" ? "2026-09-03T10:00:00.000Z" : null,
      verified: true,
      photos: [] as string[],
      createdAt: new Date(`${r.date}T12:00:00Z`).toISOString(),
    })),
  ),
].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

// ---------------------------------------------------------------------------
// Shipping zones and rates; tax (rows shaped like the database tables)
// ---------------------------------------------------------------------------

export type PreviewRate = {
  id: string;
  zoneId: string;
  name: string;
  type: "flat" | "weight";
  price: number;
  perKg: number;
  freeOver: number | null;
  minWeightGrams: number | null;
  maxWeightGrams: number | null;
  etaDays: string | null;
  active: boolean;
  sort: number;
};
export type PreviewZone = { id: string; name: string; countries: string[]; sort: number; rates: PreviewRate[] };

export const previewShipping: PreviewZone[] = [
  {
    id: "z-uk",
    name: "United Kingdom",
    countries: ["GB"],
    sort: 0,
    rates: [
      { id: "r-uk-std", zoneId: "z-uk", name: "Standard delivery", type: "flat", price: store.flatShipping, perKg: 0, freeOver: store.freeShippingOver, minWeightGrams: null, maxWeightGrams: null, etaDays: "2-3", active: true, sort: 0 },
      { id: "r-uk-exp", zoneId: "z-uk", name: "Next-day delivery", type: "flat", price: 695, perKg: 0, freeOver: null, minWeightGrams: null, maxWeightGrams: 10000, etaDays: "1", active: true, sort: 1 },
    ],
  },
  {
    id: "z-pk",
    name: "Pakistan",
    countries: ["PK"],
    sort: 1,
    rates: [{ id: "r-pk", zoneId: "z-pk", name: "Courier (TCS)", type: "weight", price: 900, perKg: 300, freeOver: 15000, minWeightGrams: null, maxWeightGrams: 20000, etaDays: "5-8", active: true, sort: 0 }],
  },
  {
    id: "z-row",
    name: "Rest of the world",
    countries: ["*"],
    sort: 2,
    rates: [{ id: "r-row", zoneId: "z-row", name: "International tracked", type: "weight", price: 1495, perKg: 500, freeOver: null, minWeightGrams: null, maxWeightGrams: 20000, etaDays: "7-14", active: true, sort: 0 }],
  },
];

export type PreviewTaxRate = { id: string; country: string; region: string | null; name: string; rateBps: number };
export const previewTax: { settings: { enabled: boolean; pricesIncludeTax: boolean; taxShipping: boolean }; rates: PreviewTaxRate[] } = {
  settings: { enabled: true, pricesIncludeTax: true, taxShipping: true },
  rates: [
    { id: "t-gb", country: "GB", region: null, name: "VAT", rateBps: 2000 },
    { id: "t-pk", country: "PK", region: null, name: "Sales tax", rateBps: 1800 },
    { id: "t-us-ca", country: "US", region: "CA", name: "Sales tax", rateBps: 725 },
  ],
};

/** Signed-in shoppers who left a cart, per day (index as previewVisits). */
export const previewAbandoned = [3, 2, 4, 3, 2, 5, 4, 3, 2, 3, 4, 2, 5, 4, 2].map((carts, i) => ({ carts, value: carts * 4150 + (i % 3) * 900 }));
