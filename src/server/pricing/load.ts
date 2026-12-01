/**
 * Loads everything the pricing engine needs from the database.
 * Pass `lock: true` inside a transaction to hold the variant and coupon rows
 * (SELECT ... FOR UPDATE) until the order is written.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import type { CouponInput, PricedLine, ShippingRateInput } from "./engine";
import { getSettings } from "../settings";

export type RequestedLine = { variantId: string; qty: number };

export type LoadedLine = PricedLine & {
  requested: number;
  stock: number;
  available: boolean;
  compareAt: number | null;
  sku: string;
  variantLabel: string;
  product: {
    id: string;
    slug: string;
    name: string;
    brand: string;
    art: s.ProductArtJson | null;
    optionName: string;
  };
};

export type MissingLine = { variantId: string; available: false };

/** Merges duplicate variant ids and clamps quantities to [1, maxQty]. */
export function normalizeLines(lines: RequestedLine[], maxQty: number, maxLines = 50): RequestedLine[] {
  const merged = new Map<string, number>();
  for (const l of lines.slice(0, 200)) {
    const qty = Math.floor(Number(l.qty) || 0);
    if (!l.variantId || qty <= 0) continue;
    merged.set(l.variantId, (merged.get(l.variantId) ?? 0) + qty);
  }
  return Array.from(merged, ([variantId, qty]) => ({ variantId, qty: Math.min(maxQty, qty) })).slice(0, maxLines);
}

export async function loadLines(db: DB, requested: RequestedLine[], opts: { lock?: boolean } = {}): Promise<{ lines: LoadedLine[]; missing: MissingLine[] }> {
  if (requested.length === 0) return { lines: [], missing: [] };
  const ids = requested.map((l) => l.variantId);
  const base = db
    .select({
      id: s.variants.id,
      productId: s.variants.productId,
      label: s.variants.label,
      sku: s.variants.sku,
      price: s.variants.price,
      compareAt: s.variants.compareAt,
      stock: s.variants.stock,
      weightGrams: s.variants.weightGrams,
      archived: s.variants.archived,
    })
    .from(s.variants)
    .where(inArray(s.variants.id, ids))
    .orderBy(s.variants.id); // stable lock order avoids deadlocks between two checkouts
  const variantRows = opts.lock ? await base.for("update") : await base;

  const productIds = Array.from(new Set(variantRows.map((v) => v.productId)));
  const productRows = productIds.length
    ? await db
        .select({
          id: s.products.id,
          slug: s.products.slug,
          name: s.products.name,
          brand: s.products.brand,
          art: s.products.art,
          optionName: s.products.optionName,
          categoryId: s.products.categoryId,
          status: s.products.status,
        })
        .from(s.products)
        .where(inArray(s.products.id, productIds))
    : [];

  const lines: LoadedLine[] = [];
  const missing: MissingLine[] = [];
  for (const req of requested) {
    const v = variantRows.find((x) => x.id === req.variantId);
    const p = v && productRows.find((x) => x.id === v.productId);
    if (!v || !p || v.archived || p.status !== "active") {
      missing.push({ variantId: req.variantId, available: false });
      continue;
    }
    const qty = Math.min(req.qty, Math.max(0, v.stock));
    lines.push({
      variantId: v.id,
      productId: p.id,
      categoryId: p.categoryId,
      unitPrice: v.price,
      qty,
      requested: req.qty,
      weightGrams: v.weightGrams,
      stock: v.stock,
      available: qty > 0,
      compareAt: v.compareAt,
      sku: v.sku,
      variantLabel: v.label,
      product: { id: p.id, slug: p.slug, name: p.name, brand: p.brand, art: p.art, optionName: p.optionName },
    });
  }
  return { lines, missing };
}

export function normalizeCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export async function loadCoupon(db: DB, code: string, opts: { lock?: boolean } = {}): Promise<CouponInput | null> {
  const q = db
    .select()
    .from(s.coupons)
    .where(eq(s.coupons.code, normalizeCode(code)))
    .limit(1);
  const [row] = opts.lock ? await q.for("update") : await q;
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    value: row.value,
    minSubtotal: row.minSubtotal,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    usageLimit: row.usageLimit,
    perCustomerLimit: row.perCustomerLimit,
    usedCount: row.usedCount,
    productIds: row.productIds,
    categoryIds: row.categoryIds,
    active: row.active,
  };
}

export async function customerCouponUses(db: DB, couponId: string, userId: string | null) {
  if (!userId) return null;
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.couponRedemptions)
    .where(and(eq(s.couponRedemptions.couponId, couponId), eq(s.couponRedemptions.userId, userId)));
  return row?.n ?? 0;
}

/** Zone whose country list has the country, else the "*" (rest of world) zone. */
export async function loadShippingRates(db: DB, country: string): Promise<ShippingRateInput[]> {
  const zones = await db.select().from(s.shippingZones).orderBy(s.shippingZones.sort);
  const cc = country.toUpperCase();
  const zone = zones.find((z) => z.countries.includes(cc)) ?? zones.find((z) => z.countries.includes("*"));
  if (!zone) return [];
  const rates = await db
    .select()
    .from(s.shippingRates)
    .where(and(eq(s.shippingRates.zoneId, zone.id), eq(s.shippingRates.active, true)))
    .orderBy(s.shippingRates.sort);
  return rates.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    price: r.price,
    perKg: r.perKg,
    freeOver: r.freeOver,
    minWeightGrams: r.minWeightGrams,
    maxWeightGrams: r.maxWeightGrams,
    etaDays: r.etaDays,
  }));
}

export async function loadTaxRateBps(db: DB, country: string, region?: string | null) {
  const cc = country.toUpperCase();
  if (region) {
    const [r] = await db
      .select({ bps: s.taxRates.rateBps })
      .from(s.taxRates)
      .where(and(eq(s.taxRates.country, cc), eq(s.taxRates.region, region)))
      .limit(1);
    if (r) return r.bps;
  }
  const [c] = await db
    .select({ bps: s.taxRates.rateBps })
    .from(s.taxRates)
    .where(and(eq(s.taxRates.country, cc), isNull(s.taxRates.region)))
    .limit(1);
  return c?.bps ?? 0;
}

export async function loadPricingContext(db: DB, country: string, region?: string | null) {
  const cfg = await getSettings(db, ["tax", "inventory", "currency", "store"]);
  const [shippingRates, rateBps] = await Promise.all([loadShippingRates(db, country), loadTaxRateBps(db, country, region)]);
  return {
    cfg,
    shippingRates,
    tax: { enabled: cfg.tax.enabled, pricesIncludeTax: cfg.tax.pricesIncludeTax, taxShipping: cfg.tax.taxShipping, rateBps },
  };
}
