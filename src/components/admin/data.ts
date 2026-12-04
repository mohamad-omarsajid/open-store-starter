import "server-only";
import { audiences as configAudiences, categories as configCategories, stages as configStages } from "@/config/store";
import { products as seedProducts } from "@/data/seed";
import {
  PREVIEW_NOW,
  PREVIEW_TODAY_START,
  getPreviewOrder,
  previewCustomers,
  previewOrders,
  previewProviders,
  previewTotp,
  previewVisits,
  type PreviewOrder,
  type PreviewProvider,
  previewCoupons,
  previewReviews,
  previewShipping,
  previewTax,
  previewThresholds,
  type PreviewCoupon,
  type PreviewReview,
  type PreviewTaxRate,
  type PreviewZone,
} from "@/data/admin-preview";
import { previewReport, type ReportData } from "./reports-data";
import {
  adminCategories,
  adminCustomers,
  adminDashboard,
  adminInventory,
  adminMe,
  adminOrder,
  adminOrders,
  adminPayments,
  adminManualPayments,
  adminProduct,
  adminProducts,
  adminReports,
  adminSettings,
  adminCoupons,
  adminAudit,
  adminSecurityEvents,
  adminSite,
  adminAttributes,
  adminReviews,
  adminShipping,
  adminTax,
  type AdminResult,
} from "@/server/admin/pages";
import { settingSchemas, type Settings } from "@/server/settings";
import { adminCall } from "@/server/admin/call";
import { currencies as configCurrencies, store as configStore } from "@/config/store";
import { siteDefaults, withSiteDefaults, type SiteConfig } from "@/config/site";
import type { AdminContext } from "./guard";
import {
  buildAlerts,
  computeKpis,
  filterHref,
  dailySeries,
  lowStock,
  revenueOf,
  topProducts,
  type Alert,
  type DayPoint,
  type Kpi,
  type Range,
  type TopProduct,
} from "./metrics";
import { money } from "./format";
import { paymentPlugins } from "@/server/payments/plugins";

/**
 * Where the admin screens get their data. Live mode (database connected,
 * admin signed in) calls the backend loaders in src/server/admin/pages.ts;
 * preview mode (no database) uses the sample data. Both return the same
 * view models, so the screens don't care which.
 */

type Ctx = Extract<AdminContext, { mode: "preview" | "live" }>;
const DAY = 86_400_000;

/** A loader failed: shown by src/app/admin/error.tsx. */
function unwrap<T>(r: AdminResult<T>): T {
  if (r.ok) return r.data;
  throw new Error(r.message || "The admin data could not be loaded.");
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d));

export function adminNow(ctx: Ctx) {
  if (ctx.mode === "preview") return { now: Date.parse(PREVIEW_NOW), todayStart: PREVIEW_TODAY_START };
  const now = Date.now();
  return { now, todayStart: Math.floor(now / DAY) * DAY };
}

// ---------------------------------------------------------------- dashboard

export type OrderRow = {
  number: string;
  name: string;
  email: string;
  createdAt: string;
  status: PreviewOrder["status"];
  paymentStatus: PreviewOrder["paymentStatus"];
  paymentProvider: string;
  total: number;
  itemCount: number;
};

const toRow = (o: PreviewOrder): OrderRow => ({
  number: o.number,
  name: o.name,
  email: o.email,
  createdAt: o.createdAt,
  status: o.status,
  paymentStatus: o.paymentStatus,
  paymentProvider: o.paymentProvider,
  total: o.total,
  itemCount: o.items.reduce((s, i) => s + i.qty, 0),
});

export type DashboardData = {
  kpis: Kpi[];
  windowLabel: string;
  compareLabel: string;
  series: DayPoint[];
  alerts: Alert[];
  top: TopProduct[];
  recent: OrderRow[];
};

const alertLinks: Record<string, { title: string; href: string; cta: string }> = {
  low_stock: { title: "Stock running low", href: "/admin/inventory?low=1", cta: "Review stock" },
  pending_orders: { title: "Orders waiting", href: "/admin/orders?status=placed,confirmed,packed", cta: "See orders to handle" },
  cod_unpaid: { title: "Cash to record", href: "/admin/orders?provider=cod&status=delivered&paymentStatus=unpaid", cta: "Mark cash received" },
  failed_payments: { title: "Failed payments", href: "/admin/orders?paymentStatus=failed", cta: "See failed payments" },
  payment_mismatch: { title: "Payment refused: wrong amount", href: "/admin/orders", cta: "Check orders" },
  "2fa_off": { title: "Two-factor sign-in is off", href: "/admin/settings/security", cta: "Turn it on" },
};

export async function loadDashboard(ctx: Ctx, range: Range): Promise<DashboardData> {
  const { now, todayStart } = adminNow(ctx);
  if (ctx.mode === "preview") {
    const k = computeKpis(previewOrders, previewVisits, todayStart, now, range);
    return {
      ...k,
      series: dailySeries(previewOrders, todayStart, 14),
      alerts: buildAlerts(previewOrders, lowStock(seedProducts, 5)),
      top: topProducts(previewOrders, now - 7 * DAY, now, 5),
      recent: previewOrders.slice(0, 6).map(toRow),
    };
  }

  const from = new Date(todayStart - 13 * DAY).toISOString();
  const weekAgo = new Date(now - 7 * DAY).toISOString();
  const [dash, rep14, rep7, recent] = await Promise.all([
    adminDashboard().then(unwrap),
    adminReports({ from, to: new Date(now).toISOString(), compare: false }).then(unwrap),
    adminReports({ from: weekAgo, to: new Date(now).toISOString(), compare: false }).then(unwrap),
    adminOrders({ pageSize: 6 }).then(unwrap),
  ]);
  const metrics = range === "today" ? dash.today : dash.week;
  const show = (format: string, n: number) => (format === "money" ? money(n) : format === "percent" ? `${n}%` : String(n));
  const kpis: Kpi[] = metrics.map((m) => ({
    key: m.key as Kpi["key"],
    label: m.label,
    value: show(m.format, m.value),
    previous: show(m.format, m.previous),
    change: m.changePct === null ? null : m.changePct / 100,
    tone: m.trend,
    explain: m.explanation,
  }));
  const series: DayPoint[] = rep14.salesOverTime.map((p, i) => ({
    day: Date.parse(`${p.day}T00:00:00Z`),
    revenue: p.revenue,
    orders: p.orders,
    partial: i === rep14.salesOverTime.length - 1,
  }));
  const alerts: Alert[] = dash.alerts.map((a) => {
    const l = alertLinks[a.key] ?? { title: "Needs a look", href: "/admin", cta: "Open" };
    return {
      key: a.key,
      tone: a.level === "danger" ? "alert" : a.level === "warning" ? "warn" : "info",
      title: a.count ? `${l.title} (${a.count})` : l.title,
      body: a.message,
      href: a.filter ? filterHref(a.filter) : l.href,
      cta: l.cta,
    };
  });
  return {
    kpis,
    windowLabel: range === "today" ? "Today so far" : "This week so far",
    compareLabel: range === "today" ? "vs the same time yesterday" : "vs the same point last week",
    series,
    alerts,
    top: rep7.topProducts.slice(0, 5).map((p) => ({ productId: p.product_id, name: p.name, units: p.units, revenue: p.revenue, orders: p.units })),
    recent: recent.items.map((o) => ({
      number: o.number,
      name: o.name ?? o.email,
      email: o.email,
      createdAt: iso(o.createdAt),
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentProvider: o.paymentProvider,
      total: o.total,
      itemCount: o.itemCount,
    })),
  };
}

// ------------------------------------------------------------------- orders

/** status: one or more statuses; paymentStatus and provider: one value each. */
export type OrdersQuery = { status?: string[]; paymentStatus?: string; provider?: string; q?: string };

/** Orders for the list. `counts` (per status) is only known in preview. */
export async function loadOrders(
  ctx: Ctx,
  f: OrdersQuery,
): Promise<{ list: OrderRow[]; total: number; counts: Record<string, number> | null; base: number | null }> {
  if (ctx.mode === "preview") {
    const q = f.q?.toLowerCase();
    const base = previewOrders.filter(
      (o) =>
        (!q || o.number.toLowerCase().includes(q) || o.email.toLowerCase().includes(q) || o.name.toLowerCase().includes(q)) &&
        (!f.paymentStatus || o.paymentStatus === f.paymentStatus) &&
        (!f.provider || o.paymentProvider === f.provider),
    );
    const list = base.filter((o) => !f.status?.length || f.status.includes(o.status)).map(toRow);
    const counts: Record<string, number> = {};
    for (const o of base) counts[o.status] = (counts[o.status] ?? 0) + 1;
    return { list, total: list.length, counts, base: base.length };
  }
  const r = unwrap(await adminOrders({ status: f.status?.join(","), paymentStatus: f.paymentStatus, provider: f.provider, search: f.q, pageSize: 100 }));
  return {
    list: r.items.map((o) => ({
      number: o.number,
      name: o.name ?? o.email,
      email: o.email,
      createdAt: iso(o.createdAt),
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentProvider: o.paymentProvider,
      total: o.total,
      itemCount: o.itemCount,
    })),
    total: r.total,
    counts: null,
    base: null,
  };
}

export type OrderDetail = PreviewOrder & { canRefund: boolean; canMarkPaid: boolean; nextAllowed: string[] | null };

export async function loadOrder(ctx: Ctx, number: string): Promise<OrderDetail | null> {
  if (ctx.mode === "preview") {
    const o = getPreviewOrder(number);
    if (!o) return null;
    return {
      ...o,
      canRefund: (o.paymentStatus === "paid" || o.paymentStatus === "partially_refunded") && o.refunded < o.total,
      canMarkPaid: o.paymentProvider === "cod" && o.paymentStatus !== "paid" && o.status !== "cancelled",
      nextAllowed: null,
    };
  }
  const r = await adminOrder(number);
  if (!r.ok && (r.status === 404 || r.code === "not_found")) return null;
  const o = unwrap(r).order;
  return {
    id: o.id,
    number: o.number,
    createdAt: iso(o.createdAt),
    customerId: o.userId,
    name: o.shippingAddress.name,
    email: o.email,
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentProvider: o.paymentProvider as PreviewOrder["paymentProvider"],
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    tax: o.tax,
    total: o.total,
    refunded: o.refunded,
    couponCode: o.couponCode,
    shippingMethod: o.shippingMethod,
    courier: o.courier,
    trackingNumber: o.trackingNumber,
    customerNote: o.customerNote,
    shippingAddress: o.shippingAddress,
    items: o.items.map((i) => ({
      productId: i.productId ?? "",
      variantId: i.variantId ?? i.id,
      name: i.name,
      variantLabel: i.variantLabel,
      sku: i.sku,
      unitPrice: i.unitPrice,
      qty: i.qty,
      lineTotal: i.lineTotal,
    })),
    events: o.events.map((e) => ({ status: e.status, paymentStatus: e.paymentStatus, note: e.note, actor: e.actor, at: iso(e.createdAt) })),
    canRefund: o.canRefund,
    canMarkPaid: o.canMarkPaid,
    nextAllowed: o.allowedNext,
  };
}

// ----------------------------------------------------------------- products

export type ProductRowData = {
  id: string;
  name: string;
  brand: string;
  category: string;
  status: string;
  photo: string | null;
  photoAlt: string;
  optionName: string;
  /** shown in the home page "Featured products" section */
  featured: boolean;
  variants: { id: string; label: string; sku: string; price: number; stock: number; lowStockThreshold: number }[];
};

/** Preview only: the four most popular sample products count as Featured. */
const previewFeatured = new Set(
  [...seedProducts]
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 4)
    .map((p) => p.id),
);

const catLabel = (id: string | null | undefined) => configCategories.find((c) => c.id === id)?.label ?? id ?? "No category";

export async function loadProductRows(ctx: Ctx): Promise<ProductRowData[]> {
  if (ctx.mode === "preview") {
    return seedProducts.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: catLabel(p.category),
      status: "active",
      featured: previewFeatured.has(p.id),
      photo: p.art.photo ?? null,
      photoAlt: p.art.photoAlt ?? "",
      optionName: p.optionName,
      variants: p.variants.map((v) => ({ id: v.id, label: v.label, sku: v.sku, price: v.price, stock: v.stock, lowStockThreshold: 5 })),
    }));
  }
  const [prods, inv] = await Promise.all([adminProducts({ pageSize: 100 }).then(unwrap), adminInventory({}).then(unwrap)]);
  return prods.items.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: catLabel(p.categoryId),
    status: p.status,
    photo: p.art?.photo ?? null,
    photoAlt: p.art?.photoAlt ?? "",
    optionName: (p as { optionName?: string }).optionName || "Option",
    featured: Boolean((p as { featured?: boolean }).featured),
    variants: inv
      .filter((v) => v.productId === p.id)
      .map((v) => ({ id: v.variantId, label: v.label, sku: v.sku, price: v.price, stock: v.stock, lowStockThreshold: v.lowStockThreshold })),
  }));
}

export type ProductEdit = {
  id: string;
  name: string;
  slug: string;
  brand: string;
  category: string;
  summary: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  status: "draft" | "active" | "archived";
  featured: boolean;
  optionName: string;
  photo: string | null;
  photoAlt: string;
  /** Live only: the product art (holds the photo when there are no image rows). */
  art: { kind: string; color: string; accent: string; panel: string; photo?: string; photoAlt?: string } | null;
  /** Saved images (live only). The first one is the main photo. */
  images: { url: string; alt: string; publicId: string | null; width: number | null; height: number | null }[];
  variants: {
    id: string;
    label: string;
    sku: string;
    price: number;
    compareAt: number | null;
    stock: number;
    lowStockThreshold: number;
    weightGrams: number;
  }[];
};

export async function loadProductEdit(ctx: Ctx, id: string): Promise<{ product: ProductEdit; categories: { id: string; label: string }[] } | null> {
  if (ctx.mode === "preview") {
    const p = seedProducts.find((x) => x.id === id);
    if (!p) return null;
    return {
      categories: configCategories.map((c) => ({ id: c.id, label: c.label })),
      product: {
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand,
        category: p.category,
        summary: p.summary,
        description: p.description,
        seoTitle: "",
        seoDescription: "",
        seoKeywords: "",
        status: "active",
        featured: previewFeatured.has(p.id),
        optionName: p.optionName,
        photo: p.art.photo ?? null,
        photoAlt: p.art.photoAlt ?? "",
        images: [],
        art: null,
        variants: p.variants.map((v) => ({
          id: v.id,
          label: v.label,
          sku: v.sku,
          price: v.price,
          compareAt: v.compareAt ?? null,
          stock: v.stock,
          lowStockThreshold: 5,
          weightGrams: v.weightGrams,
        })),
      },
    };
  }
  const [r, cats] = await Promise.all([adminProduct(id), adminCategories()]);
  if (!r.ok && (r.status === 404 || r.code === "not_found")) return null;
  const p = unwrap(r).product;
  const img = p.images[0];
  return {
    categories: unwrap(cats).map((c) => ({ id: c.id, label: c.label })),
    product: {
      id: p.id,
      name: p.name,
      slug: p.slug,
      brand: p.brand,
      category: p.categoryId ?? "",
      summary: p.summary,
      description: p.description,
      seoTitle: p.seoTitle ?? "",
      seoDescription: p.seoDescription ?? "",
      seoKeywords: (p as { seoKeywords?: string | null }).seoKeywords ?? "",
      featured: Boolean((p as { featured?: boolean }).featured),
      status: p.status,
      optionName: p.optionName,
      photo: img?.url ?? p.art?.photo ?? null,
      photoAlt: img?.alt ?? p.art?.photoAlt ?? "",
      variants: p.variants
        .filter((v) => !v.archived)
        .map((v) => ({
          id: v.id,
          label: v.label,
          sku: v.sku,
          price: v.price,
          compareAt: v.compareAt,
          stock: v.stock,
          lowStockThreshold: v.lowStockThreshold,
          weightGrams: v.weightGrams,
        })),
      art: p.art ?? null,
      images: p.images.map((i) => ({ url: i.url, alt: i.alt, publicId: i.publicId, width: i.width, height: i.height })),
    },
  };
}

// ---------------------------------------------------------------- customers

export type CustomerRow = {
  id: string;
  name: string;
  email: string;
  place: string | null;
  blocked: boolean;
  orders: number;
  spend: number;
  lastOrderAt: string | null;
  lastOrderNumber: string | null;
};

export async function loadCustomers(ctx: Ctx, q: string): Promise<CustomerRow[]> {
  const t = q.toLowerCase();
  if (ctx.mode === "preview") {
    return previewCustomers
      .filter((c) => !t || c.name.toLowerCase().includes(t) || c.email.toLowerCase().includes(t))
      .map((c) => {
        const mine = previewOrders.filter((o) => o.customerId === c.id);
        return {
          id: c.id,
          name: c.name,
          email: c.email,
          place: `${c.city}, ${c.country}`,
          blocked: c.blocked,
          orders: mine.filter((o) => o.status !== "cancelled").length,
          spend: mine.reduce((s, o) => s + revenueOf(o), 0),
          lastOrderAt: mine[0]?.createdAt ?? null,
          lastOrderNumber: mine[0]?.number ?? null,
        };
      })
      .sort((x, y) => y.spend - x.spend);
  }
  const r = unwrap(await adminCustomers({ search: q || undefined, pageSize: 100 }));
  return r.items
    .map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      place: null,
      blocked: c.blocked,
      orders: c.orders,
      spend: c.totalSpend,
      lastOrderAt: c.lastOrderAt ? iso(c.lastOrderAt) : null,
      lastOrderNumber: c.lastOrderNumber ?? null,
    }))
    .sort((x, y) => y.spend - x.spend);
}

// ----------------------------------------------------------------- settings

export type SettingsData = {
  store: Settings<"store">;
  currency: Settings<"currency">;
  maintenance: Settings<"maintenance">;
  emailTemplates: Settings<"emailTemplates">;
  security: Settings<"security">;
  totp: { enabled: boolean; required: boolean; verifiedAt: string | null; backupCodesLeft: number };
  providers: PreviewProvider[];
};

/** `fallback` = schema defaults for preview (built by the page, which may import zod schemas). */
export async function loadSettings(ctx: Ctx, fallback: Omit<SettingsData, "totp" | "providers">): Promise<SettingsData> {
  if (ctx.mode === "preview") return { ...fallback, totp: previewTotp, providers: previewProviders };
  const [all, providers, me] = await Promise.all([adminSettings().then(unwrap), adminPayments().then(unwrap), adminMe().then(unwrap)]);
  const pick = <K extends keyof typeof fallback>(k: K) => (all[k] ?? fallback[k]) as (typeof fallback)[K];
  return {
    store: pick("store"),
    currency: pick("currency"),
    maintenance: pick("maintenance"),
    emailTemplates: pick("emailTemplates"),
    security: pick("security"),
    totp: { ...me.twoFactor, verifiedAt: me.twoFactor.verifiedAt ? iso(me.twoFactor.verifiedAt) : null },
    providers: providers.map((p) => ({
      id: p.id as PreviewProvider["id"],
      name: p.name,
      description: p.description,
      enabled: p.enabled,
      missing: p.missing,
      fields: p.fields.map((f) => ({ ...f, source: f.source as PreviewProvider["fields"][number]["source"] })),
    })),
  };
}

// ---------------------------------------------------------------- inventory

export type InventoryRow = {
  variantId: string;
  sku: string;
  label: string;
  productId: string;
  productName: string;
  productStatus: string;
  stock: number;
  lowStockThreshold: number;
  price: number;
};

export async function loadInventory(ctx: Ctx, q: { low: boolean; search: string }): Promise<InventoryRow[]> {
  const t = q.search.toLowerCase();
  if (ctx.mode === "preview") {
    return seedProducts
      .flatMap((p) =>
        p.variants.map((v) => ({
          variantId: v.id,
          sku: v.sku,
          label: v.label,
          productId: p.id,
          productName: p.name,
          productStatus: "active",
          stock: v.stock,
          lowStockThreshold: previewThresholds[v.id] ?? 5,
          price: v.price,
        })),
      )
      .filter((r) => (!q.low || r.stock <= r.lowStockThreshold) && (!t || r.productName.toLowerCase().includes(t) || r.sku.toLowerCase().includes(t)))
      .sort((a, b) => a.stock - b.stock || a.productName.localeCompare(b.productName));
  }
  return unwrap(await adminInventory({ low: q.low, search: q.search || undefined })).map((v) => ({
    variantId: v.variantId,
    sku: v.sku,
    label: v.label,
    productId: v.productId,
    productName: v.productName,
    productStatus: v.productStatus,
    stock: v.stock,
    lowStockThreshold: v.lowStockThreshold,
    price: v.price,
  }));
}

// ------------------------------------------------------------------ coupons

export type CouponRow = PreviewCoupon;

export async function loadCoupons(
  ctx: Ctx,
): Promise<{ coupons: CouponRow[]; products: { id: string; name: string }[]; categories: { id: string; label: string }[] }> {
  if (ctx.mode === "preview") {
    return {
      coupons: previewCoupons,
      products: seedProducts.map((p) => ({ id: p.id, name: p.name })),
      categories: configCategories.map((c) => ({ id: c.id, label: c.label })),
    };
  }
  const [list, prods, cats] = await Promise.all([adminCoupons().then(unwrap), adminProducts({ pageSize: 100 }).then(unwrap), adminCategories().then(unwrap)]);
  return {
    coupons: list.map(({ coupon: c, redemptions, discountGiven, revenue, customers }) => ({
      id: c.id,
      code: c.code,
      description: c.description,
      type: c.type,
      value: c.value,
      minSubtotal: c.minSubtotal,
      startsAt: c.startsAt ? iso(c.startsAt) : null,
      endsAt: c.endsAt ? iso(c.endsAt) : null,
      usageLimit: c.usageLimit,
      perCustomerLimit: c.perCustomerLimit,
      productIds: c.productIds,
      categoryIds: c.categoryIds,
      active: c.active,
      createdAt: iso(c.createdAt),
      redemptions,
      discountGiven,
      revenue,
      customers,
    })),
    products: prods.items.map((p) => ({ id: p.id, name: p.name })),
    categories: cats.map((c) => ({ id: c.id, label: c.label })),
  };
}

// ------------------------------------------------------------------ reviews

export type ReviewRow = PreviewReview;
export const REVIEWS_PAGE = 25;

/** status: "pending" | "approved" | "hidden" | undefined (all); rating: exact stars. */
export async function loadReviews(ctx: Ctx, q: { status?: string; rating?: number; page: number }): Promise<{ reviews: ReviewRow[]; hasMore: boolean }> {
  if (ctx.mode === "preview") {
    const all = previewReviews.filter((r) => (!q.status || r.status === q.status) && (!q.rating || r.rating === q.rating));
    const start = (q.page - 1) * REVIEWS_PAGE;
    return { reviews: all.slice(start, start + REVIEWS_PAGE), hasMore: all.length > start + REVIEWS_PAGE };
  }
  const rows = unwrap(await adminReviews({ status: q.status, rating: q.rating, page: q.page, pageSize: REVIEWS_PAGE }));
  return {
    reviews: rows.map(({ review: r, productName, productSlug }) => ({
      id: r.id,
      productId: r.productId,
      productName,
      productSlug,
      authorName: r.authorName,
      rating: r.rating,
      title: r.title,
      body: r.body,
      status: r.status,
      adminReply: r.adminReply,
      adminReplyAt: r.adminReplyAt ? iso(r.adminReplyAt) : null,
      verified: Boolean(r.orderId),
      photos: (r as { photos?: string[] }).photos ?? [],
      createdAt: iso(r.createdAt),
    })),
    hasMore: rows.length >= REVIEWS_PAGE,
  };
}

// ---------------------------------------------------------- shipping, tax

export type ZoneRow = PreviewZone;

export async function loadShipping(ctx: Ctx): Promise<ZoneRow[]> {
  if (ctx.mode === "preview") return previewShipping;
  return unwrap(await adminShipping()).map((z) => ({
    id: z.id,
    name: z.name,
    countries: z.countries,
    sort: z.sort,
    rates: z.rates.map((r) => ({
      id: r.id,
      zoneId: r.zoneId,
      name: r.name,
      type: r.type,
      price: r.price,
      perKg: r.perKg,
      freeOver: r.freeOver,
      minWeightGrams: r.minWeightGrams,
      maxWeightGrams: r.maxWeightGrams,
      etaDays: r.etaDays,
      active: r.active,
      sort: r.sort,
    })),
  }));
}

export type TaxData = { settings: { enabled: boolean; pricesIncludeTax: boolean; taxShipping: boolean }; rates: PreviewTaxRate[] };

export async function loadTax(ctx: Ctx): Promise<TaxData> {
  if (ctx.mode === "preview") return previewTax;
  const r = unwrap(await adminTax());
  const st = r.settings as Partial<TaxData["settings"]>;
  return {
    settings: { enabled: st.enabled ?? true, pricesIncludeTax: st.pricesIncludeTax ?? true, taxShipping: st.taxShipping ?? true },
    rates: (r.rates as PreviewTaxRate[]).map((x) => ({ id: x.id, country: x.country, region: x.region, name: x.name, rateBps: x.rateBps })),
  };
}

// ------------------------------------------------------------------ reports

export async function loadReport(ctx: Ctx, q: { from: number; to: number; compare: boolean }): Promise<ReportData> {
  if (ctx.mode === "preview") return previewReport(q.from, q.to, q.compare);
  const r = unwrap(await adminReports({ from: new Date(q.from).toISOString(), to: new Date(q.to).toISOString(), compare: q.compare }));
  return {
    from: q.from,
    to: q.to,
    compare: q.compare,
    totals: r.totals,
    previousTotals: r.previousTotals ?? null,
    salesOverTime: r.salesOverTime,
    previousSalesOverTime: r.previousSalesOverTime,
    topProducts: r.topProducts,
    topCategories: r.topCategories,
    revenueByPaymentMethod: r.revenueByPaymentMethod,
    couponImpact: r.couponImpact,
    repeatVsNew: r.repeatVsNew,
    abandonedCarts: r.abandonedCarts,
  };
}

// -------------------------------------------------------------- site config

/** How the storefront looks and reads (Appearance). Preview: the built-in defaults. */
export async function loadSite(ctx: Ctx): Promise<SiteConfig> {
  if (ctx.mode === "preview") return siteDefaults;
  return withSiteDefaults(unwrap(await adminSite()));
}

// ------------------------------------------------- categories, departments

export type TaxonomyItem = {
  /** category id or department slug (used in shop URLs) */
  id: string;
  label: string;
  blurb: string;
  photo: string | null;
  sort: number;
  /** products using it; null when the backend does not say */
  products: number | null;
  /** categories only */
  seoKeywords?: string;
};

export async function loadCategories(ctx: Ctx): Promise<TaxonomyItem[]> {
  if (ctx.mode === "preview") {
    return configCategories.map((c, i) => ({
      id: c.id,
      label: c.label,
      blurb: c.blurb,
      photo: c.photo,
      sort: i,
      products: seedProducts.filter((p) => p.category === c.id).length,
    }));
  }
  const [cats, prods] = await Promise.all([adminCategories().then(unwrap), adminProducts({ pageSize: 100 }).then(unwrap)]);
  const full = prods.total <= prods.items.length;
  return [...(Array.isArray(cats) ? cats : [])]
    .sort((a, b) => a.sort - b.sort)
    .map((c) => ({
      id: c.id,
      label: c.label,
      blurb: c.blurb,
      photo: (c as { photo?: string | null }).photo ?? null,
      sort: c.sort,
      products: full ? (prods.items ?? []).filter((p) => p.categoryId === c.id).length : null,
      seoKeywords: (c as { seoKeywords?: string | null }).seoKeywords ?? "",
    }));
}

/**
 * Values of a generic attribute: "audience" = departments (who it's for),
 * "stage" = ranges (New in, Essentials…). Also returns the attribute's own label.
 */
export async function loadAttribute(ctx: Ctx, key: "audience" | "stage"): Promise<{ attributeLabel: string; items: TaxonomyItem[] }> {
  if (ctx.mode === "preview") {
    if (key === "audience")
      return {
        attributeLabel: "Department",
        items: configAudiences.map((a, i) => ({
          id: a.id,
          label: a.label,
          blurb: "",
          photo: a.photo,
          sort: i,
          products: seedProducts.filter((p) => p.audience.includes(a.id)).length,
        })),
      };
    return {
      attributeLabel: "Range",
      items: configStages.map((s, i) => ({
        id: s.id,
        label: s.label,
        blurb: "",
        photo: null,
        sort: i,
        products: seedProducts.filter((p) => (p.stages as string[]).includes(s.id)).length,
      })),
    };
  }
  const attrs = unwrap(await adminAttributes());
  const attr = (Array.isArray(attrs) ? attrs : []).find((x) => x.key === key);
  return {
    attributeLabel: attr?.label ?? (key === "audience" ? "Department" : "Range"),
    // productCount comes from the backend; deleting a value still in use is refused there too (409 in_use).
    items: [...(attr?.values ?? [])]
      .sort((x, y) => x.sort - y.sort)
      .map((v) => ({ id: v.slug, label: v.label, blurb: "", photo: v.photo, sort: v.sort, products: (v as { productCount?: number }).productCount ?? null })),
  };
}

/** All settings screens: real settings live, schema defaults (filled from the store config) in preview. */
export function loadAllSettings(ctx: Ctx) {
  return loadSettings(ctx, {
    store: settingSchemas.store.parse({ name: configStore.name, tagline: configStore.tagline, supportEmail: configStore.supportEmail }),
    currency: settingSchemas.currency.parse({ base: "GBP", currencies: configCurrencies }),
    maintenance: settingSchemas.maintenance.parse({}),
    emailTemplates: settingSchemas.emailTemplates.parse({}),
    security: settingSchemas.security.parse({}),
  });
}

// ---------------------------------------------------------------- payments

/** One gateway card on /admin > Payments. */
export type PaymentProviderView = Omit<PreviewProvider, "id"> & {
  id: string;
  kind: "online" | "offline";
  /** Switched on and every required key present. */
  connected: boolean;
  setupHelp: { label: string; url: string; steps: string } | null;
};
export type ManualMethodView = { id: string; name: string; instructions: string; countries: string[]; enabled: boolean };

/** Gateways (Stripe, PayPal, cash on delivery) plus the owner's custom methods. */
export async function loadPayments(ctx: Ctx): Promise<{ providers: PaymentProviderView[]; manual: ManualMethodView[] }> {
  if (ctx.mode === "preview") {
    const providers = paymentPlugins.map((plugin): PaymentProviderView => {
      const p = previewProviders.find((x) => x.id === plugin.id);
      const fields =
        p?.fields ??
        plugin.settingsSchema.map((f) => ({
          key: f.key,
          label: f.label,
          type: f.type,
          required: Boolean(f.required),
          options: f.options,
          help: f.help,
          env: f.env,
          value: null,
          hint: null,
          set: false,
          source: null,
        }));
      const missing = p?.missing ?? plugin.settingsSchema.filter((f) => f.required).map((f) => f.key);
      const enabled = p?.enabled ?? false;
      return {
        id: plugin.id,
        name: p?.name ?? plugin.name,
        description: p?.description ?? plugin.description,
        enabled,
        fields,
        missing,
        kind: plugin.kind,
        connected: enabled && missing.length === 0,
        setupHelp: plugin.setupHelp ?? null,
      };
    });
    return { providers, manual: [] };
  }
  const [providers, manual] = await Promise.all([adminPayments().then(unwrap), adminManualPayments().then(unwrap)]);
  return {
    providers: providers.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      enabled: p.enabled,
      missing: p.missing,
      kind: p.kind,
      connected: p.connected,
      setupHelp: p.setupHelp,
      fields: p.fields.map((f) => ({ ...f, source: f.source as PreviewProvider["fields"][number]["source"] })),
    })),
    manual,
  };
}

/** Orders waiting for the shop: placed, confirmed or packed. */
export async function loadNeedsActionCount(ctx: Ctx): Promise<number> {
  if (ctx.mode === "preview") return previewOrders.filter((o) => ["placed", "confirmed", "packed"].includes(o.status)).length;
  return unwrap(await adminOrders({ status: "placed,confirmed,packed", pageSize: 1 })).total;
}

/** Category choices for the product form. */
export async function loadCategoryOptions(ctx: Ctx) {
  if (ctx.mode === "preview") return configCategories.map((c) => ({ id: c.id, label: c.label }));
  return unwrap(await adminCategories()).map((c) => ({ id: c.id, label: c.label }));
}

// ------------------------------------------------------------- activity log

export type AuditRow = {
  id: string;
  at: string;
  actorEmail: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  data: unknown;
  ip: string | null;
};
export type AuditQuery = { action?: string; search?: string; from?: string; to?: string; page: number };
export const AUDIT_PAGE = 50;

/** Sample entries for preview, built from the sample orders and a few admin changes. */
function previewAudit(): AuditRow[] {
  const owner = "owner@example.com";
  const rows: AuditRow[] = [];
  for (const o of previewOrders)
    for (const e of o.events)
      if (e.actor === "admin" && e.status)
        rows.push({
          id: `${o.id}-${e.at}`,
          at: e.at,
          actorEmail: owner,
          action: e.status === "cancelled" ? "order.cancel" : "order.status",
          entity: "order",
          entityId: o.number,
          data: { to: e.status, ...(e.note ? { note: e.note } : {}) },
          ip: "81.2.69.160",
        });
  const now = Date.parse(PREVIEW_NOW);
  const extra: [number, string, string, string, unknown][] = [
    [0.4, "2fa.verify", "user", "owner", {}],
    [1.2, "product.update", "product", "p2", { fields: ["variants"] }],
    [2.5, "inventory.adjust", "variant", "p1-s", { delta: 24, reason: "restock" }],
    [3.1, "coupon.update", "coupon", "cp2", { code: "FREESHIP" }],
    [5.6, "settings.update", "settings", "store", { fields: ["supportEmail"] }],
    [8.2, "payment.update", "payment_provider", "paypal", { fields: ["enabled"] }],
  ];
  for (const [days, action, entity, entityId, data] of extra)
    rows.push({
      id: `x-${action}-${days}`,
      at: new Date(now - days * 86_400_000).toISOString(),
      actorEmail: owner,
      action,
      entity,
      entityId,
      data,
      ip: "81.2.69.160",
    });
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export async function loadAudit(ctx: Ctx, q: AuditQuery): Promise<{ items: AuditRow[]; total: number; actions: { action: string; count: number }[] }> {
  if (ctx.mode === "preview") {
    const all = previewAudit();
    const counts = new Map<string, number>();
    for (const r of all) counts.set(r.action, (counts.get(r.action) ?? 0) + 1);
    const t = q.search?.toLowerCase();
    const from = q.from ? Date.parse(`${q.from}T00:00:00Z`) : null;
    const to = q.to ? Date.parse(`${q.to}T23:59:59Z`) : null;
    const list = all.filter(
      (r) =>
        (!q.action || r.action.startsWith(q.action)) &&
        (!t || r.action.includes(t) || (r.actorEmail ?? "").toLowerCase().includes(t) || (r.entityId ?? "").toLowerCase().includes(t)) &&
        (from === null || Date.parse(r.at) >= from) &&
        (to === null || Date.parse(r.at) <= to),
    );
    const start = (q.page - 1) * AUDIT_PAGE;
    return {
      items: list.slice(start, start + AUDIT_PAGE),
      total: list.length,
      actions: [...counts].map(([action, count]) => ({ action, count })).sort((a, b) => a.action.localeCompare(b.action)),
    };
  }
  const r = unwrap(
    await adminAudit({
      action: q.action,
      search: q.search,
      from: q.from ? `${q.from}T00:00:00.000Z` : undefined,
      to: q.to ? `${q.to}T23:59:59.999Z` : undefined,
      page: q.page,
      pageSize: AUDIT_PAGE,
    }),
  );
  return {
    items: r.items.map((x) => ({
      id: String(x.id),
      at: iso(x.at),
      actorEmail: x.actorEmail,
      action: x.action,
      entity: x.entity,
      entityId: x.entityId,
      data: x.data,
      ip: x.ip,
    })),
    total: r.total,
    actions: r.actions,
  };
}

export type SignInEvent = { id: string; type: string; email: string | null; ip: string | null; detail: string | null; at: string };

export async function loadSecurityEvents(ctx: Ctx): Promise<SignInEvent[]> {
  if (ctx.mode === "preview") {
    const now = Date.parse(PREVIEW_NOW);
    const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
    return [
      { id: "e1", type: "login_failed", email: "owner@example.com", ip: "81.2.69.160", detail: "Wrong password", at: ago(3) },
      { id: "e2", type: "admin_refused", email: "someone@example.com", ip: "203.0.113.24", detail: "Not the admin account", at: ago(20) },
      { id: "e3", type: "2fa_failed", email: "owner@example.com", ip: "81.2.69.160", detail: "Code didn’t match", at: ago(27) },
      { id: "e4", type: "login_failed", email: "admin@example.com", ip: "198.51.100.7", detail: "No such account", at: ago(52) },
    ];
  }
  return unwrap(await adminSecurityEvents()).map((e) => ({ id: e.id, type: e.type, email: e.email, ip: e.ip, detail: e.detail, at: iso(e.createdAt) }));
}

// -------------------------------------------------------------------- pages

export type ShopPage = {
  id: string;
  slug: string;
  title: string;
  body: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  published: boolean;
  showInFooter: boolean;
  sort: number;
  updatedAt: string;
};

const demoPages: ShopPage[] = [
  {
    id: "pg-about",
    slug: "about",
    title: "About us",
    body: "We are a small independent shop.\n\nEvery product is chosen by hand, and we answer every email ourselves.",
    seoTitle: "",
    seoDescription: "Who we are and how we choose what we sell.",
    seoKeywords: "about, independent shop",
    published: true,
    showInFooter: true,
    sort: 0,
    updatedAt: "2026-11-20T10:00:00.000Z",
  },
  {
    id: "pg-delivery",
    slug: "delivery-and-returns",
    title: "Delivery and returns",
    body: "Orders placed before 3pm are sent the same day.\n\nYou can return anything within 30 days for a full refund.",
    seoTitle: "",
    seoDescription: "Delivery times, costs and how to return an order.",
    seoKeywords: "delivery, returns, refund",
    published: false,
    showInFooter: false,
    sort: 1,
    updatedAt: "2026-11-28T16:30:00.000Z",
  },
];

const toPage = (p: Partial<ShopPage> & { updatedAt?: unknown }): ShopPage => ({
  id: String(p.id ?? ""),
  slug: p.slug ?? "",
  title: p.title ?? "",
  body: p.body ?? "",
  seoTitle: p.seoTitle ?? "",
  seoDescription: p.seoDescription ?? "",
  seoKeywords: p.seoKeywords ?? "",
  published: Boolean(p.published),
  showInFooter: Boolean(p.showInFooter),
  sort: Number(p.sort ?? 0),
  updatedAt: p.updatedAt ? iso(p.updatedAt) : "",
});

export async function loadPages(ctx: Ctx): Promise<ShopPage[]> {
  if (ctx.mode === "preview") return demoPages;
  // TODO(backend): switch to adminPages() from src/server/admin/pages.ts once it exists.
  const data = unwrap(await adminCall<unknown>("GET", "pages"));
  const rows = Array.isArray(data) ? data : Array.isArray((data as { items?: unknown })?.items) ? (data as { items: unknown[] }).items : [];
  return (rows as Partial<ShopPage>[]).map(toPage).sort((a, b) => a.sort - b.sort);
}

export async function loadPage(ctx: Ctx, id: string): Promise<ShopPage | null> {
  if (ctx.mode === "preview") return demoPages.find((p) => p.id === id) ?? null;
  // TODO(backend): switch to adminPage(id) once it exists.
  const r = await adminCall<unknown>("GET", `pages/${encodeURIComponent(id)}`);
  if (!r.ok && (r.status === 404 || r.code === "not_found")) return null;
  const data = unwrap(r) as { page?: Partial<ShopPage> } & Partial<ShopPage>;
  return toPage(data.page ?? data);
}

// ----------------------------------------------------------------- database

export type DatabaseStatus = {
  connected: boolean;
  kind: string | null;
  host: string | null;
  database: string | null;
  latencyMs: number | null;
  migrationsUpToDate: boolean | null;
  productCount: number | null;
  lastCheckedAt: string | null;
  /** set when the status could not be read */
  error?: string;
};

export async function loadDatabaseStatus(ctx: Ctx): Promise<DatabaseStatus> {
  const empty: DatabaseStatus = {
    connected: false,
    kind: null,
    host: null,
    database: null,
    latencyMs: null,
    migrationsUpToDate: null,
    productCount: null,
    lastCheckedAt: null,
  };
  if (ctx.mode === "preview") return empty;
  // TODO(backend): switch to adminDatabaseStatus() from src/server/admin/pages.ts once it exists.
  const r = await adminCall<Partial<DatabaseStatus> & { lastCheckedAt?: unknown }>("GET", "database");
  if (!r.ok) return { ...empty, error: r.message };
  return { ...empty, ...r.data, lastCheckedAt: r.data.lastCheckedAt ? iso(r.data.lastCheckedAt) : null };
}
