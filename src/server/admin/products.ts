import { and, asc, desc, eq, ilike, inArray, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { refreshSearchTerms } from "@/db/seed";
import { AppError, conflict, notFound } from "../errors";
import { buildSearchText } from "../search/text";
import { patchOf } from "../validation";
import { isSafeImage } from "../site-schema";

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes")
  .max(120);

const money = z.number().int().min(0).max(100_000_000);

export const variantInput = z.object({
  id: z.string().max(64).optional(),
  label: z.string().trim().min(1).max(80),
  sku: z.string().trim().min(1).max(64),
  price: money,
  compareAt: money.nullable().optional(),
  stock: z.number().int().min(0).max(1_000_000).optional(),
  lowStockThreshold: z.number().int().min(0).max(100_000).optional(),
  /** Omit to keep the current weight (new variants get 0). */
  weightGrams: z.number().int().min(0).max(1_000_000).optional(),
});

const hexColor = z.string().regex(/^#[0-9a-fA-F]{3,8}$/, "Use a colour like #1A1A1A");

export const imageInput = z.object({
  url: z.string().trim().max(500).refine(isSafeImage, "Use an https:// image or an uploaded file"),
  alt: z.string().trim().min(1, "Alt text is required for accessibility").max(200),
  publicId: z.string().max(200).nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

export const productInput = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(80).default(""),
  categoryId: z.string().max(64).nullable().default(null),
  status: z.enum(["draft", "active", "archived"]).default("draft"),
  featured: z.boolean().default(false),
  summary: z.string().trim().max(400).default(""),
  description: z.string().trim().max(10_000).default(""),
  details: z.array(z.string().trim().max(200)).max(30).default([]),
  tags: z.array(z.string().trim().toLowerCase().max(40)).max(30).default([]),
  keywords: z.array(z.string().trim().toLowerCase().max(40)).max(30).default([]),
  optionName: z.string().trim().max(40).default("Option"),
  art: z
    .object({
      kind: z.string().max(20),
      color: hexColor,
      accent: hexColor,
      panel: hexColor,
      photo: z.string().trim().max(600).refine(isSafeImage, "Use an https:// image or an uploaded file").optional(),
      photoAlt: z.string().max(200).optional(),
      /** second photo shown when the card is hovered */
      photo2: z.string().trim().max(600).refine(isSafeImage, "Use an https:// image or an uploaded file").optional(),
    })
    .nullable()
    .optional(),
  seoTitle: z.string().trim().max(70).nullable().optional(),
  seoDescription: z.string().trim().max(170).nullable().optional(),
  /** comma-separated */
  seoKeywords: z.string().trim().max(300).nullable().optional(),
  /** Generic attributes: { audience: ["home"], stage: ["premium"] } */
  attributes: z.record(z.string().max(40), z.array(z.string().max(64)).max(20)).default({}),
  images: z.array(imageInput).max(12).default([]),
  variants: z.array(variantInput).min(1, "Add at least one variant").max(100),
});

export const productPatch = patchOf(productInput);

export type ProductInput = z.infer<typeof productInput>;

/** Recomputes the search-ready field from the product, its category and attribute labels. */
export async function refreshSearchText(db: DB, productId: string) {
  const p = await db.query.products.findFirst({ where: eq(s.products.id, productId) });
  if (!p) return;
  const [cat] = p.categoryId ? await db.select({ label: s.categories.label }).from(s.categories).where(eq(s.categories.id, p.categoryId)) : [];
  const labels = await db
    .select({ label: s.attributeValues.label })
    .from(s.productAttributeValues)
    .innerJoin(s.attributeValues, eq(s.attributeValues.id, s.productAttributeValues.valueId))
    .where(eq(s.productAttributeValues.productId, productId));
  await db
    .update(s.products)
    .set({
      searchText: buildSearchText({
        name: p.name,
        brand: p.brand,
        categoryLabel: cat?.label,
        tags: p.tags,
        keywords: p.keywords,
        attributeLabels: labels.map((l) => l.label),
      }),
    })
    .where(eq(s.products.id, productId));
}

async function setAttributes(db: DB, productId: string, attrs: Record<string, string[]>) {
  await db.delete(s.productAttributeValues).where(eq(s.productAttributeValues.productId, productId));
  const ids: string[] = [];
  for (const [key, slugs] of Object.entries(attrs)) {
    if (!slugs.length) continue;
    const attr = await db.query.attributes.findFirst({ where: eq(s.attributes.key, key) });
    if (!attr) throw new AppError("bad_attribute", `Unknown attribute "${key}"`, 400);
    const values = await db
      .select({ id: s.attributeValues.id, slug: s.attributeValues.slug })
      .from(s.attributeValues)
      .where(and(eq(s.attributeValues.attributeId, attr.id), inArray(s.attributeValues.slug, slugs)));
    const missing = slugs.filter((x) => !values.some((v) => v.slug === x));
    if (missing.length) throw new AppError("bad_attribute", `Unknown ${attr.label}: ${missing.join(", ")}`, 400);
    ids.push(...values.map((v) => v.id));
  }
  if (ids.length) await db.insert(s.productAttributeValues).values(ids.map((valueId) => ({ productId, valueId })));
}

async function setImages(db: DB, productId: string, images: z.infer<typeof imageInput>[]) {
  await db.delete(s.productImages).where(eq(s.productImages.productId, productId));
  if (images.length) {
    await db.insert(s.productImages).values(
      images.map((img, i) => ({
        productId,
        url: img.url,
        alt: img.alt,
        publicId: img.publicId ?? null,
        width: img.width ?? null,
        height: img.height ?? null,
        sort: i,
      })),
    );
  }
}

/** Creates/updates variants by id (or SKU). Variants left out are archived, never deleted (orders point at them). */
async function syncVariants(db: DB, productId: string, list: z.infer<typeof variantInput>[], actorUserId: string | null) {
  const skus = list.map((v) => v.sku);
  if (new Set(skus).size !== skus.length) throw new AppError("duplicate_sku", "Two variants share a SKU", 400);
  const taken = await db.select({ sku: s.variants.sku, productId: s.variants.productId }).from(s.variants).where(inArray(s.variants.sku, skus));
  const clash = taken.find((t) => t.productId !== productId);
  if (clash) throw conflict("sku_taken", `SKU ${clash.sku} is used by another product`);

  const existing = await db.select().from(s.variants).where(eq(s.variants.productId, productId));
  const keep: string[] = [];
  for (const [i, v] of list.entries()) {
    const current = existing.find((e) => (v.id && e.id === v.id) || e.sku === v.sku);
    if (v.compareAt != null && v.compareAt <= v.price) throw new AppError("bad_compare_at", `"Was" price must be above the price (${v.sku})`, 400);
    if (current) {
      await db
        .update(s.variants)
        .set({
          label: v.label,
          sku: v.sku,
          price: v.price,
          compareAt: v.compareAt ?? null,
          ...(v.weightGrams !== undefined ? { weightGrams: v.weightGrams } : {}),
          sort: i,
          archived: false,
          ...(v.lowStockThreshold !== undefined ? { lowStockThreshold: v.lowStockThreshold } : {}),
        })
        .where(eq(s.variants.id, current.id));
      if (v.stock !== undefined && v.stock !== current.stock) {
        await adjustStock(db, { variantId: current.id, set: v.stock, reason: "adjustment", note: "Product edit", actorUserId });
      }
      keep.push(current.id);
    } else {
      const [created] = await db
        .insert(s.variants)
        .values({
          productId,
          label: v.label,
          sku: v.sku,
          price: v.price,
          compareAt: v.compareAt ?? null,
          stock: v.stock ?? 0,
          lowStockThreshold: v.lowStockThreshold ?? 5,
          weightGrams: v.weightGrams ?? 0,
          sort: i,
        })
        .returning();
      if (created.stock) {
        await db
          .insert(s.stockMovements)
          .values({ variantId: created.id, delta: created.stock, stockAfter: created.stock, reason: "restock", note: "Initial stock", actorUserId });
      }
      keep.push(created.id);
    }
  }
  await db
    .update(s.variants)
    .set({ archived: true })
    .where(and(eq(s.variants.productId, productId), keep.length ? notInArray(s.variants.id, keep) : sql`true`));
}

/** refreshTerms: false when the caller refreshes the search vocabulary once itself (CSV import). */
type SaveOpts = { refreshTerms?: boolean };

export async function createProduct(db: DB, input: ProductInput, actorUserId: string | null, opts: SaveOpts = {}) {
  const product = await db.transaction(async (tx) => {
    const exists = await tx.query.products.findFirst({ where: eq(s.products.slug, input.slug) });
    if (exists) throw conflict("slug_taken", "Another product already uses that URL slug");
    const [p] = await tx
      .insert(s.products)
      .values({
        slug: input.slug,
        name: input.name,
        brand: input.brand,
        categoryId: input.categoryId,
        status: input.status,
        featured: input.featured,
        summary: input.summary,
        description: input.description,
        details: input.details,
        tags: input.tags,
        keywords: input.keywords,
        optionName: input.optionName,
        art:
          input.art ??
          (input.images[0]
            ? { kind: "box", color: "#0E1F1A", accent: "#FF6B3D", panel: "#EEEEEE", photo: input.images[0].url, photoAlt: input.images[0].alt }
            : null),
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        seoKeywords: input.seoKeywords ?? null,
      })
      .returning();
    await setAttributes(tx, p.id, input.attributes);
    await setImages(tx, p.id, input.images);
    await syncVariants(tx, p.id, input.variants, actorUserId);
    await refreshSearchText(tx, p.id);
    return p;
  });
  if (opts.refreshTerms !== false) await refreshSearchTerms(db);
  return product;
}

export async function updateProduct(db: DB, id: string, patch: z.infer<typeof productPatch>, actorUserId: string | null, opts: SaveOpts = {}) {
  const product = await db.transaction(async (tx) => {
    const current = await tx.query.products.findFirst({ where: eq(s.products.id, id) });
    if (!current) throw notFound("Product not found");
    if (patch.slug && patch.slug !== current.slug) {
      const exists = await tx.query.products.findFirst({ where: eq(s.products.slug, patch.slug) });
      if (exists) throw conflict("slug_taken", "Another product already uses that URL slug");
    }
    const { attributes, images, variants, ...fields } = patch;
    const art =
      images && images[0] && !patch.art
        ? { ...(current.art ?? { kind: "box", color: "#0E1F1A", accent: "#FF6B3D", panel: "#EEEEEE" }), photo: images[0].url, photoAlt: images[0].alt }
        : patch.art;
    const [p] = await tx
      .update(s.products)
      .set({ ...fields, ...(art !== undefined ? { art } : {}), updatedAt: new Date() })
      .where(eq(s.products.id, id))
      .returning();
    if (attributes) await setAttributes(tx, id, attributes);
    if (images) await setImages(tx, id, images);
    if (variants) await syncVariants(tx, id, variants, actorUserId);
    await refreshSearchText(tx, id);
    return { product: p, previousSlug: current.slug };
  });
  if (opts.refreshTerms !== false) await refreshSearchTerms(db);
  return product;
}

export async function listAdminProducts(db: DB, q: { search?: string; status?: string; categoryId?: string; page: number; pageSize: number }) {
  const where = [
    q.search ? or(ilike(s.products.name, `%${q.search}%`), ilike(s.products.brand, `%${q.search}%`), ilike(s.products.slug, `%${q.search}%`)) : undefined,
    q.status && ["draft", "active", "archived"].includes(q.status) ? eq(s.products.status, q.status as "active") : undefined,
    q.categoryId ? eq(s.products.categoryId, q.categoryId) : undefined,
  ].filter(Boolean);
  const cond = where.length ? and(...where) : undefined;
  const [items, [{ total }]] = await Promise.all([
    db
      .select({
        id: s.products.id,
        slug: s.products.slug,
        name: s.products.name,
        brand: s.products.brand,
        status: s.products.status,
        featured: s.products.featured,
        categoryId: s.products.categoryId,
        art: s.products.art,
        updatedAt: s.products.updatedAt,
        variantCount: sql<number>`(select count(*)::int from variants v where v.product_id = "products"."id" and not v.archived)`,
        stock: sql<number>`(select coalesce(sum(stock),0)::int from variants v where v.product_id = "products"."id" and not v.archived)`,
        minPrice: sql<number>`(select min(price) from variants v where v.product_id = "products"."id" and not v.archived)`,
      })
      .from(s.products)
      .where(cond)
      .orderBy(desc(s.products.updatedAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(s.products)
      .where(cond),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function getAdminProduct(db: DB, id: string) {
  const p = await db.query.products.findFirst({ where: eq(s.products.id, id) });
  if (!p) throw notFound("Product not found");
  const [variantRows, images, attrs] = await Promise.all([
    db.select().from(s.variants).where(eq(s.variants.productId, id)).orderBy(asc(s.variants.sort)),
    db.select().from(s.productImages).where(eq(s.productImages.productId, id)).orderBy(asc(s.productImages.sort)),
    db
      .select({ key: s.attributes.key, slug: s.attributeValues.slug })
      .from(s.productAttributeValues)
      .innerJoin(s.attributeValues, eq(s.attributeValues.id, s.productAttributeValues.valueId))
      .innerJoin(s.attributes, eq(s.attributes.id, s.attributeValues.attributeId))
      .where(eq(s.productAttributeValues.productId, id)),
  ]);
  const attributes: Record<string, string[]> = {};
  for (const a of attrs) (attributes[a.key] ??= []).push(a.slug);
  const { searchVector: _sv, ...rest } = p;
  void _sv;
  return { ...rest, variants: variantRows, images, attributes };
}

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

export async function adjustStock(
  db: DB,
  a: {
    variantId: string;
    delta?: number;
    set?: number;
    reason: "restock" | "adjustment" | "import" | "return";
    note?: string | null;
    actorUserId: string | null;
  },
) {
  return db.transaction(async (tx) => {
    const [v] = await tx.select().from(s.variants).where(eq(s.variants.id, a.variantId)).for("update");
    if (!v) throw notFound("Variant not found");
    const next = a.set !== undefined ? a.set : v.stock + (a.delta ?? 0);
    if (next < 0) throw new AppError("negative_stock", "Stock can't go below zero", 400);
    const delta = next - v.stock;
    if (delta === 0) return v;
    const [updated] = await tx.update(s.variants).set({ stock: next }).where(eq(s.variants.id, v.id)).returning();
    await tx.insert(s.stockMovements).values({
      variantId: v.id,
      delta,
      stockAfter: next,
      reason: a.reason,
      note: a.note ?? null,
      actorUserId: a.actorUserId,
    });
    return updated;
  });
}

export async function inventoryList(db: DB, q: { lowOnly?: boolean; search?: string }) {
  return db
    .select({
      variantId: s.variants.id,
      sku: s.variants.sku,
      label: s.variants.label,
      stock: s.variants.stock,
      lowStockThreshold: s.variants.lowStockThreshold,
      price: s.variants.price,
      productId: s.products.id,
      productName: s.products.name,
      productStatus: s.products.status,
      low: sql<boolean>`${s.variants.stock} <= ${s.variants.lowStockThreshold}`,
    })
    .from(s.variants)
    .innerJoin(s.products, eq(s.products.id, s.variants.productId))
    .where(
      and(
        eq(s.variants.archived, false),
        q.lowOnly ? sql`${s.variants.stock} <= ${s.variants.lowStockThreshold}` : undefined,
        q.search ? or(ilike(s.products.name, `%${q.search}%`), ilike(s.variants.sku, `%${q.search}%`)) : undefined,
      ),
    )
    .orderBy(asc(s.variants.stock), asc(s.products.name))
    .limit(1000);
}

export async function stockHistory(db: DB, variantId: string) {
  return db
    .select({
      id: s.stockMovements.id,
      delta: s.stockMovements.delta,
      stockAfter: s.stockMovements.stockAfter,
      reason: s.stockMovements.reason,
      note: s.stockMovements.note,
      orderId: s.stockMovements.orderId,
      orderNumber: s.orders.number,
      by: s.user.email,
      at: s.stockMovements.createdAt,
    })
    .from(s.stockMovements)
    .leftJoin(s.user, eq(s.user.id, s.stockMovements.actorUserId))
    .leftJoin(s.orders, eq(s.orders.id, s.stockMovements.orderId))
    .where(eq(s.stockMovements.variantId, variantId))
    .orderBy(desc(s.stockMovements.createdAt))
    .limit(500);
}

/** Bulk edit price / "was" price / stock across many variants in one go. */
export const bulkEditInput = z.object({
  changes: z
    .array(
      z.object({
        variantId: z.string().max(64),
        price: money.optional(),
        compareAt: money.nullable().optional(),
        stock: z.number().int().min(0).max(1_000_000).optional(),
        lowStockThreshold: z.number().int().min(0).max(100_000).optional(),
      }),
    )
    .min(1)
    .max(1000),
});

export async function bulkEdit(db: DB, input: z.infer<typeof bulkEditInput>, actorUserId: string | null) {
  // One transaction for the whole batch: one commit instead of one per change, and all or nothing.
  return db.transaction(async (tx) => bulkEditIn(tx as unknown as DB, input, actorUserId));
}

async function bulkEditIn(db: DB, input: z.infer<typeof bulkEditInput>, actorUserId: string | null) {
  let updated = 0;
  for (const c of input.changes) {
    const set: Partial<typeof s.variants.$inferInsert> = {};
    if (c.price !== undefined) set.price = c.price;
    if (c.compareAt !== undefined) set.compareAt = c.compareAt;
    if (c.lowStockThreshold !== undefined) set.lowStockThreshold = c.lowStockThreshold;
    if (Object.keys(set).length) {
      const r = await db.update(s.variants).set(set).where(eq(s.variants.id, c.variantId)).returning({ id: s.variants.id });
      if (r.length) updated++;
    }
    if (c.stock !== undefined) {
      await adjustStock(db, { variantId: c.variantId, set: c.stock, reason: "adjustment", note: "Bulk edit", actorUserId });
      updated++;
    }
  }
  return { updated };
}

// ---------------------------------------------------------------------------
// CSV import / export (one row per variant)
// ---------------------------------------------------------------------------

export const csvColumns = [
  "slug",
  "name",
  "brand",
  "category",
  "status",
  "featured",
  "option_name",
  "summary",
  "description",
  "details",
  "tags",
  "keywords",
  "attributes",
  "seo_title",
  "seo_description",
  "seo_keywords",
  "image_url",
  "image_alt",
  "variant_label",
  "sku",
  "price",
  "compare_at",
  "stock",
  "low_stock_threshold",
  "weight_grams",
];

const toMajor = (minor: number | null) => (minor === null ? "" : (minor / 100).toFixed(2));
const toMinor = (major: string) => (major.trim() === "" ? null : Math.round(Number(major) * 100));

export async function exportProductsCsvRows(db: DB) {
  const products = await db.select().from(s.products).orderBy(asc(s.products.slug));
  const variants = await db.select().from(s.variants).where(eq(s.variants.archived, false)).orderBy(asc(s.variants.sort));
  const images = await db.select().from(s.productImages).orderBy(asc(s.productImages.sort));
  const attrs = await db
    .select({ productId: s.productAttributeValues.productId, key: s.attributes.key, slug: s.attributeValues.slug })
    .from(s.productAttributeValues)
    .innerJoin(s.attributeValues, eq(s.attributeValues.id, s.productAttributeValues.valueId))
    .innerJoin(s.attributes, eq(s.attributes.id, s.attributeValues.attributeId));
  const rows: Record<string, unknown>[] = [];
  for (const p of products) {
    const img = images.find((i) => i.productId === p.id);
    const a = attrs.filter((x) => x.productId === p.id).map((x) => `${x.key}:${x.slug}`);
    for (const v of variants.filter((x) => x.productId === p.id)) {
      rows.push({
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        category: p.categoryId ?? "",
        status: p.status,
        option_name: p.optionName,
        summary: p.summary,
        description: p.description,
        details: p.details,
        tags: p.tags,
        keywords: p.keywords,
        attributes: a,
        seo_title: p.seoTitle ?? "",
        seo_description: p.seoDescription ?? "",
        seo_keywords: p.seoKeywords ?? "",
        featured: p.featured ? "yes" : "",
        image_url: img?.url ?? "",
        image_alt: img?.alt ?? "",
        variant_label: v.label,
        sku: v.sku,
        price: toMajor(v.price),
        compare_at: toMajor(v.compareAt),
        stock: v.stock,
        low_stock_threshold: v.lowStockThreshold,
        weight_grams: v.weightGrams,
      });
    }
  }
  return rows;
}

const list = (s: string | undefined) =>
  (s ?? "")
    .split("|")
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Imports the export format. Rows are grouped by slug; a product that exists is
 * updated, otherwise created. Variants match by SKU. `dryRun` validates only.
 */
export async function importProductsCsv(db: DB, rows: Record<string, string>[], opts: { dryRun: boolean; actorUserId: string | null }) {
  const errors: { row: number; message: string }[] = [];
  const groups = new Map<string, { first: number; rows: Record<string, string>[] }>();
  rows.forEach((r, i) => {
    const slug = (r.slug ?? "").trim().toLowerCase();
    if (!slug) return errors.push({ row: i + 2, message: "Missing slug" });
    const g = groups.get(slug) ?? { first: i + 2, rows: [] };
    g.rows.push(r);
    groups.set(slug, g);
  });
  const parsed: { slug: string; input: ProductInput; row: number }[] = [];
  for (const [slug, g] of groups) {
    const f = g.rows[0];
    const attributes: Record<string, string[]> = {};
    for (const pair of list(f.attributes)) {
      const [k, v] = pair.split(":");
      if (k && v) (attributes[k] ??= []).push(v);
    }
    const candidate = {
      slug,
      name: f.name,
      brand: f.brand ?? "",
      categoryId: f.category || null,
      status: (f.status || "draft") as "draft",
      summary: f.summary ?? "",
      description: f.description ?? "",
      details: list(f.details),
      tags: list(f.tags),
      keywords: list(f.keywords),
      optionName: f.option_name || "Option",
      seoTitle: f.seo_title || null,
      seoDescription: f.seo_description || null,
      seoKeywords: f.seo_keywords || null,
      featured: /^(yes|true|1|y)$/i.test(f.featured ?? ""),
      attributes,
      images: f.image_url ? [{ url: f.image_url, alt: f.image_alt || f.name }] : [],
      variants: g.rows.map((r) => ({
        label: r.variant_label,
        sku: r.sku,
        price: toMinor(r.price) ?? NaN,
        compareAt: toMinor(r.compare_at ?? ""),
        stock: r.stock === "" || r.stock === undefined ? undefined : Number(r.stock),
        lowStockThreshold: r.low_stock_threshold ? Number(r.low_stock_threshold) : undefined,
        weightGrams: Number(r.weight_grams || 0),
      })),
    };
    const result = productInput.safeParse(candidate);
    if (!result.success) {
      errors.push({ row: g.first, message: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
      continue;
    }
    parsed.push({ slug, input: result.data, row: g.first });
  }
  let created = 0;
  let updated = 0;
  if (!opts.dryRun) {
    // The search vocabulary is rebuilt once at the end, not once per product (that read every product each time).
    for (const p of parsed) {
      try {
        const existing = await db.query.products.findFirst({ where: eq(s.products.slug, p.slug) });
        if (existing) {
          await updateProduct(db, existing.id, p.input, opts.actorUserId, { refreshTerms: false });
          updated++;
        } else {
          await createProduct(db, p.input, opts.actorUserId, { refreshTerms: false });
          created++;
        }
      } catch (err) {
        errors.push({ row: p.row, message: err instanceof Error ? err.message : "Failed" });
      }
    }
    if (created || updated) await refreshSearchTerms(db);
  }
  return { products: parsed.length, created, updated, errors, dryRun: opts.dryRun };
}
