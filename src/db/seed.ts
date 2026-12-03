/**
 * Loads the demo catalogue (src/data/seed.ts) and sensible store defaults
 * into an empty database. Used by `npm run setup` and by the tests.
 *
 * Generic on purpose: categories and the two attribute lists come from
 * src/config/store.ts, so a store that renames them gets its own labels.
 */
import { sql } from "drizzle-orm";
import type { DB } from "./types";
import * as s from "./schema";
import { buildSearchText } from "../server/search/text";
import { isSeedFeatured } from "./featured";
import { demoPages } from "../server/pages/service";

export type SeedProduct = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  audience: readonly string[];
  stages: readonly string[];
  tags: string[];
  keywords: string[];
  summary: string;
  description: string;
  details: string[];
  rating: number;
  reviewCount: number;
  popularity: number;
  featured?: boolean;
  createdAt: string;
  art: s.ProductArtJson;
  optionName: string;
  variants: { id: string; label: string; sku: string; price: number; compareAt?: number; stock: number; weightGrams: number }[];
  reviews: { id: string; author: string; rating: number; date: string; title: string; body: string }[];
};

export type SeedInput = {
  products: SeedProduct[];
  categories: readonly { id: string; label: string; blurb?: string; photo?: string }[];
  /** First generic attribute (data field `audience`). */
  audiences: readonly { id: string; label: string; single?: string; photo?: string }[];
  /** Second generic attribute (data field `stages`). */
  stages: readonly { id: string; label: string }[];
  attributeLabels?: { audience?: string; stage?: string };
  store: { name: string; tagline?: string; supportEmail?: string; freeShippingOver: number; flatShipping: number; codMaxOrder: number };
  currencies: Record<string, { label: string; locale: string; rate: number }>;
  baseCurrency: string;
  country?: string;
};

export async function isCatalogEmpty(db: DB) {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(s.products);
  return (row?.n ?? 0) === 0;
}

export async function refreshSearchTerms(db: DB) {
  await db.execute(sql`REFRESH MATERIALIZED VIEW "search_terms"`);
}

/** Store-wide defaults. Safe to run again: existing rows are left alone. */
export async function seedDefaults(db: DB, input: SeedInput) {
  const country = input.country ?? "GB";
  await db
    .insert(s.settings)
    .values([
      {
        key: "store",
        value: {
          name: input.store.name,
          tagline: input.store.tagline ?? "",
          supportEmail: input.store.supportEmail ?? "help@example.com",
          country,
        },
      },
      { key: "currency", value: { base: input.baseCurrency, currencies: input.currencies } },
      { key: "tax", value: { enabled: true, pricesIncludeTax: true, taxShipping: true } },
      { key: "security", value: { adminTotpRequired: false, stepUpFreshMinutes: 10 } },
    ])
    .onConflictDoNothing();

  await db
    .insert(s.paymentProviders)
    .values([
      { id: "stripe", enabled: false, sort: 1 },
      { id: "paypal", enabled: false, sort: 2 },
      {
        id: "cod",
        enabled: true,
        sort: 3,
        publicSettings: { countries: [country], maxOrder: input.store.codMaxOrder, instructions: "Pay in cash when your order arrives." },
      },
    ])
    .onConflictDoNothing();

  const [zones] = await db.select({ n: sql<number>`count(*)::int` }).from(s.shippingZones);
  if ((zones?.n ?? 0) === 0) {
    const [home] = await db
      .insert(s.shippingZones)
      .values({ name: "Domestic", countries: [country], sort: 0 })
      .returning();
    const [world] = await db
      .insert(s.shippingZones)
      .values({ name: "Rest of world", countries: ["*"], sort: 1 })
      .returning();
    await db.insert(s.shippingRates).values([
      {
        zoneId: home.id,
        name: "Standard delivery",
        type: "flat",
        price: input.store.flatShipping,
        freeOver: input.store.freeShippingOver,
        etaDays: "2-4",
        sort: 0,
      },
      { zoneId: home.id, name: "Express delivery", type: "flat", price: input.store.flatShipping * 2 + 100, etaDays: "1", sort: 1 },
      { zoneId: world.id, name: "International", type: "weight", price: 999, perKg: 400, etaDays: "5-10", sort: 0 },
    ]);
  }

  await db.insert(s.taxRates).values({ country, region: null, name: "VAT", rateBps: 2000 }).onConflictDoNothing();

  await db
    .insert(s.coupons)
    .values([
      { code: "WELCOME10", description: "10% off your first order", type: "percent", value: 10, perCustomerLimit: 1 },
      { code: "FREESHIP", description: "Free delivery over 20", type: "free_shipping", value: 0, minSubtotal: 2000 },
    ])
    .onConflictDoNothing();

  // Starter pages (About us, Delivery & returns) on a fresh store.
  const [pageCount] = await db.select({ n: sql<number>`count(*)::int` }).from(s.pages);
  if ((pageCount?.n ?? 0) === 0) {
    await db
      .insert(s.pages)
      .values(demoPages.map((p) => ({ ...p, seoTitle: p.seoTitle ?? null, seoDescription: p.seoDescription ?? null })))
      .onConflictDoNothing();
  }
}

/** Inserts the demo catalogue. Call only on an empty catalogue. */
export async function seedCatalog(db: DB, input: SeedInput) {
  const catLabel = new Map(input.categories.map((c) => [c.id, c.label]));

  await db
    .insert(s.categories)
    .values(input.categories.map((c, i) => ({ id: c.id, label: c.label, blurb: c.blurb ?? "", photo: c.photo ?? null, sort: i })))
    .onConflictDoNothing();

  await db
    .insert(s.attributes)
    .values([
      { id: "audience", key: "audience", label: input.attributeLabels?.audience ?? "Department", sort: 0 },
      { id: "stage", key: "stage", label: input.attributeLabels?.stage ?? "Range", sort: 1 },
    ])
    .onConflictDoNothing();

  const valueId = (attr: string, slug: string) => `${attr}:${slug}`;
  const audienceLabel = new Map(input.audiences.map((a) => [a.id, a.label]));
  const stageLabel = new Map(input.stages.map((a) => [a.id, a.label]));
  await db
    .insert(s.attributeValues)
    .values([
      ...input.audiences.map((a, i) => ({
        id: valueId("audience", a.id),
        attributeId: "audience",
        slug: a.id,
        label: a.label,
        single: a.single ?? null,
        photo: a.photo ?? null,
        sort: i,
      })),
      ...input.stages.map((a, i) => ({ id: valueId("stage", a.id), attributeId: "stage", slug: a.id, label: a.label, sort: i })),
    ])
    .onConflictDoNothing();

  for (const p of input.products) {
    const attributeLabels = [...p.audience.map((a) => audienceLabel.get(a) ?? a), ...p.stages.map((x) => stageLabel.get(x) ?? x)];
    await db.insert(s.products).values({
      id: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      categoryId: catLabel.has(p.category) ? p.category : null,
      status: "active",
      summary: p.summary,
      description: p.description,
      details: p.details,
      tags: p.tags,
      keywords: p.keywords,
      optionName: p.optionName,
      art: p.art,
      ratingAvg: p.rating,
      reviewCount: p.reviewCount,
      popularity: p.popularity,
      featured: isSeedFeatured(p),
      searchText: buildSearchText({
        name: p.name,
        brand: p.brand,
        categoryLabel: catLabel.get(p.category),
        tags: p.tags,
        keywords: p.keywords,
        attributeLabels,
      }),
      createdAt: new Date(p.createdAt),
    });

    if (p.art?.photo) {
      await db.insert(s.productImages).values({ productId: p.id, url: p.art.photo, alt: p.art.photoAlt ?? p.name, sort: 0 });
    }

    const links = [...p.audience.map((a) => valueId("audience", a)), ...p.stages.map((x) => valueId("stage", x))].filter((v, i, arr) => arr.indexOf(v) === i);
    if (links.length) {
      await db
        .insert(s.productAttributeValues)
        .values(links.map((v) => ({ productId: p.id, valueId: v })))
        .onConflictDoNothing();
    }

    await db.insert(s.variants).values(
      p.variants.map((v, i) => ({
        id: v.id,
        productId: p.id,
        label: v.label,
        sku: v.sku,
        price: v.price,
        compareAt: v.compareAt ?? null,
        stock: v.stock,
        weightGrams: v.weightGrams,
        sort: i,
      })),
    );
    await db
      .insert(s.stockMovements)
      .values(p.variants.map((v) => ({ variantId: v.id, delta: v.stock, stockAfter: v.stock, reason: "seed" as const, note: "Demo data" })));

    if (p.reviews.length) {
      await db.insert(s.reviews).values(
        p.reviews.map((r) => ({
          id: r.id,
          productId: p.id,
          authorName: r.author,
          rating: r.rating,
          title: r.title,
          body: r.body,
          status: "approved" as const,
          createdAt: new Date(r.date),
        })),
      );
    }
  }

  await refreshSearchTerms(db);
}
