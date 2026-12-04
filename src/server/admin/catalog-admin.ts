import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { conflict, notFound } from "../errors";
import { refreshSearchText } from "./products";
import { refreshSearchTerms } from "@/db/seed";
import { isSafeImage } from "../site-schema";

/** Tile photos: https:// or our own /uploads/<file> (same rule as the site settings). */
const safeImage = z.string().trim().max(600).refine(isSafeImage, "Use an https:// image or an uploaded file");

// ---------------------------------------------------------------------------
// Categories and generic attributes (renamable: "Department", "Range", ...)
// ---------------------------------------------------------------------------

const idSlug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(64);

export const categoryInput = z.object({
  id: idSlug,
  label: z.string().trim().min(1).max(80),
  blurb: z.string().trim().max(200).default(""),
  photo: safeImage.nullable().optional(),
  parentId: z.string().max(64).nullable().optional(),
  sort: z.number().int().default(0),
  seoTitle: z.string().trim().max(70).nullable().optional(),
  seoDescription: z.string().trim().max(170).nullable().optional(),
  /** comma-separated */
  seoKeywords: z.string().trim().max(300).nullable().optional(),
});

async function reindexAll(db: DB, where?: ReturnType<typeof eq>) {
  const ids = await db.select({ id: s.products.id }).from(s.products).where(where);
  // One transaction: one commit for the whole batch instead of one per product.
  await db.transaction(async (tx) => {
    for (const { id } of ids) await refreshSearchText(tx, id);
  });
  await refreshSearchTerms(db);
}

export async function upsertCategory(db: DB, input: z.infer<typeof categoryInput>) {
  const [row] = await db
    .insert(s.categories)
    .values({ ...input, photo: input.photo ?? null, parentId: input.parentId ?? null })
    .onConflictDoUpdate({ target: s.categories.id, set: { ...input, photo: input.photo ?? null, parentId: input.parentId ?? null } })
    .returning();
  await reindexAll(db, eq(s.products.categoryId, row.id));
  return row;
}

export async function deleteCategory(db: DB, id: string) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.products)
    .where(eq(s.products.categoryId, id));
  if (n > 0) throw conflict("in_use", `${n} product(s) still use this category`);
  await db.delete(s.categories).where(eq(s.categories.id, id));
}

export const attributeInput = z.object({ label: z.string().trim().min(1).max(60), sort: z.number().int().optional(), filterable: z.boolean().optional() });
export const attributeValueInput = z.object({
  slug: idSlug,
  label: z.string().trim().min(1).max(60),
  single: z.string().trim().max(60).nullable().optional(),
  photo: safeImage.nullable().optional(),
  sort: z.number().int().default(0),
});

export async function listAttributes(db: DB) {
  const attrs = await db.select().from(s.attributes).orderBy(asc(s.attributes.sort));
  const values = await db
    .select({
      id: s.attributeValues.id,
      attributeId: s.attributeValues.attributeId,
      slug: s.attributeValues.slug,
      label: s.attributeValues.label,
      single: s.attributeValues.single,
      photo: s.attributeValues.photo,
      sort: s.attributeValues.sort,
      /** products (any status) that use this value; deleting is refused while > 0 */
      productCount: sql<number>`(select count(*)::int from product_attribute_values pav where pav.value_id = "attribute_values"."id")`,
    })
    .from(s.attributeValues)
    .orderBy(asc(s.attributeValues.sort));
  return attrs.map((a) => ({ ...a, values: values.filter((v) => v.attributeId === a.id) }));
}

/** Renames an attribute (e.g. "Department" -> "Collection"). */
export async function updateAttribute(db: DB, key: string, input: z.infer<typeof attributeInput>) {
  const [row] = await db.update(s.attributes).set(input).where(eq(s.attributes.key, key)).returning();
  if (!row) throw notFound("Attribute not found");
  return row;
}

export async function createAttribute(db: DB, key: string, input: z.infer<typeof attributeInput>) {
  const [row] = await db
    .insert(s.attributes)
    .values({ id: key, key, label: input.label, sort: input.sort ?? 0, filterable: input.filterable ?? true })
    .onConflictDoNothing()
    .returning();
  if (!row) throw conflict("exists", "That attribute already exists");
  return row;
}

export async function upsertAttributeValue(db: DB, key: string, input: z.infer<typeof attributeValueInput>) {
  const attr = await db.query.attributes.findFirst({ where: eq(s.attributes.key, key) });
  if (!attr) throw notFound("Attribute not found");
  const id = `${attr.id}:${input.slug}`;
  const values = { label: input.label, single: input.single ?? null, photo: input.photo ?? null, sort: input.sort };
  const [row] = await db
    .insert(s.attributeValues)
    .values({ id, attributeId: attr.id, slug: input.slug, ...values })
    .onConflictDoUpdate({ target: s.attributeValues.id, set: values })
    .returning();
  // Labels are part of the search field.
  const linked = await db.select({ id: s.productAttributeValues.productId }).from(s.productAttributeValues).where(eq(s.productAttributeValues.valueId, id));
  if (linked.length)
    await db.transaction(async (tx) => {
      for (const l of linked) await refreshSearchText(tx, l.id);
    });
  await refreshSearchTerms(db);
  return row;
}

export async function deleteAttributeValue(db: DB, key: string, slug: string) {
  const attr = await db.query.attributes.findFirst({ where: eq(s.attributes.key, key) });
  if (!attr) throw notFound("Attribute not found");
  const id = `${attr.id}:${slug}`;
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.productAttributeValues)
    .where(eq(s.productAttributeValues.valueId, id));
  if (n > 0) throw conflict("in_use", `${n} product(s) still use this ${attr.label.toLowerCase()}`);
  await db.delete(s.attributeValues).where(eq(s.attributeValues.id, id));
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export async function listCustomers(db: DB, q: { search?: string; page: number; pageSize: number }) {
  const cond = and(eq(s.user.role, "customer"), q.search ? or(ilike(s.user.email, `%${q.search}%`), ilike(s.user.name, `%${q.search}%`)) : undefined);
  const stats = sql`(select count(*)::int from orders o where o.user_id = "user"."id" and o.status <> 'cancelled')`;
  const [items, [{ total }]] = await Promise.all([
    db
      .select({
        id: s.user.id,
        name: s.user.name,
        email: s.user.email,
        blocked: s.user.blocked,
        createdAt: s.user.createdAt,
        orders: sql<number>`${stats}`,
        totalSpend: sql<number>`(select coalesce(sum(o.total - o.refunded),0)::int from orders o where o.user_id = "user"."id" and o.status <> 'cancelled')`,
        lastOrderAt: sql<Date | null>`(select max(o3.created_at) from orders o3 where o3.user_id = "user"."id")`,
        lastOrderNumber: sql<string | null>`(select o2.number from orders o2 where o2.user_id = "user"."id" order by o2.created_at desc limit 1)`,
      })
      .from(s.user)
      .where(cond)
      .orderBy(desc(s.user.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(s.user)
      .where(cond),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function getCustomer(db: DB, id: string) {
  const u = await db.query.user.findFirst({ where: eq(s.user.id, id) });
  if (!u) throw notFound("Customer not found");
  const [orders, addresses] = await Promise.all([
    db
      .select({
        id: s.orders.id,
        number: s.orders.number,
        status: s.orders.status,
        paymentStatus: s.orders.paymentStatus,
        total: s.orders.total,
        createdAt: s.orders.createdAt,
      })
      .from(s.orders)
      .where(eq(s.orders.userId, id))
      .orderBy(desc(s.orders.createdAt)),
    db.select().from(s.addresses).where(eq(s.addresses.userId, id)),
  ]);
  const counted = orders.filter((o) => o.status !== "cancelled");
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified,
    blocked: u.blocked,
    blockedReason: u.blockedReason,
    createdAt: u.createdAt,
    totalSpend: counted.reduce((n, o) => n + o.total, 0),
    orderCount: counted.length,
    lastOrderAt: orders[0]?.createdAt ?? null,
    orders,
    addresses,
  };
}

/** Blocking signs the customer out everywhere and stops new sign-ins and checkouts. */
export async function setBlocked(db: DB, id: string, blocked: boolean, reason?: string) {
  const [u] = await db
    .update(s.user)
    .set({ blocked, blockedReason: blocked ? (reason ?? null) : null })
    .where(and(eq(s.user.id, id), eq(s.user.role, "customer")))
    .returning();
  if (!u) throw notFound("Customer not found");
  if (blocked) await db.delete(s.session).where(eq(s.session.userId, id));
  return { id: u.id, blocked: u.blocked };
}

// ---------------------------------------------------------------------------
// Coupons
// ---------------------------------------------------------------------------

export const couponInput = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,40}$/, "3-40 letters, numbers, - or _"),
    description: z.string().trim().max(200).nullable().optional(),
    type: z.enum(["percent", "fixed", "free_shipping"]),
    value: z.number().int().min(0).max(100_000_000).default(0),
    minSubtotal: z.number().int().min(0).default(0),
    startsAt: z.coerce.date().nullable().optional(),
    endsAt: z.coerce.date().nullable().optional(),
    usageLimit: z.number().int().positive().nullable().optional(),
    perCustomerLimit: z.number().int().positive().nullable().optional(),
    productIds: z.array(z.string().max(64)).max(500).default([]),
    categoryIds: z.array(z.string().max(64)).max(100).default([]),
    active: z.boolean().default(true),
  })
  .refine((c) => c.type !== "percent" || (c.value >= 1 && c.value <= 100), { message: "Percent must be 1-100", path: ["value"] })
  .refine((c) => c.type !== "fixed" || c.value > 0, { message: "Amount must be above 0", path: ["value"] })
  .refine((c) => !c.startsAt || !c.endsAt || c.startsAt < c.endsAt, { message: "End must be after start", path: ["endsAt"] });

export async function listCoupons(db: DB) {
  return db
    .select({
      coupon: s.coupons,
      redemptions: sql<number>`(select count(*)::int from coupon_redemptions r where r.coupon_id = "coupons"."id")`,
      discountGiven: sql<number>`(select coalesce(sum(r.amount),0)::int from coupon_redemptions r where r.coupon_id = "coupons"."id")`,
      revenue: sql<number>`(select coalesce(sum(o.total - o.refunded),0)::int from orders o where o.coupon_id = "coupons"."id" and o.status <> 'cancelled')`,
      customers: sql<number>`(select count(distinct r.user_id)::int from coupon_redemptions r where r.coupon_id = "coupons"."id")`,
    })
    .from(s.coupons)
    .orderBy(desc(s.coupons.createdAt));
}

export async function saveCoupon(db: DB, input: z.infer<typeof couponInput>, id?: string) {
  const values = {
    ...input,
    description: input.description ?? null,
    startsAt: input.startsAt ?? null,
    endsAt: input.endsAt ?? null,
    usageLimit: input.usageLimit ?? null,
    perCustomerLimit: input.perCustomerLimit ?? null,
  };
  const clash = await db.query.coupons.findFirst({ where: eq(s.coupons.code, input.code) });
  if (clash && clash.id !== id) throw conflict("code_taken", "Another coupon uses that code");
  if (id) {
    const [row] = await db.update(s.coupons).set(values).where(eq(s.coupons.id, id)).returning();
    if (!row) throw notFound("Coupon not found");
    return row;
  }
  const [row] = await db.insert(s.coupons).values(values).returning();
  return row;
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export async function listReviews(db: DB, q: { status?: string; productId?: string; rating?: number; page: number; pageSize: number }) {
  const cond = and(
    q.rating && q.rating >= 1 && q.rating <= 5 ? eq(s.reviews.rating, Math.round(q.rating)) : undefined,
    q.status && ["pending", "approved", "hidden"].includes(q.status) ? eq(s.reviews.status, q.status as "pending") : undefined,
    q.productId ? eq(s.reviews.productId, q.productId) : undefined,
  );
  return db
    .select({ review: s.reviews, productName: s.products.name, productSlug: s.products.slug })
    .from(s.reviews)
    .innerJoin(s.products, eq(s.products.id, s.reviews.productId))
    .where(cond)
    .orderBy(desc(s.reviews.createdAt))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
}

// ---------------------------------------------------------------------------
// Shipping and tax
// ---------------------------------------------------------------------------

export const zoneInput = z.object({
  name: z.string().trim().min(1).max(80),
  countries: z
    .array(
      z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^([A-Z]{2}|\*)$/),
    )
    .min(1)
    .max(250),
  sort: z.number().int().default(0),
});

export const rateInput = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["flat", "weight"]),
  price: z.number().int().min(0),
  perKg: z.number().int().min(0).default(0),
  freeOver: z.number().int().min(0).nullable().optional(),
  minWeightGrams: z.number().int().min(0).nullable().optional(),
  maxWeightGrams: z.number().int().min(0).nullable().optional(),
  etaDays: z.string().trim().max(20).nullable().optional(),
  active: z.boolean().default(true),
  sort: z.number().int().default(0),
});

export async function listShipping(db: DB) {
  const zones = await db.select().from(s.shippingZones).orderBy(asc(s.shippingZones.sort));
  const rates = await db.select().from(s.shippingRates).orderBy(asc(s.shippingRates.sort));
  return zones.map((z) => ({ ...z, rates: rates.filter((r) => r.zoneId === z.id) }));
}

export const taxRateInput = z.object({
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/),
  region: z.string().trim().max(80).nullable().optional(),
  name: z.string().trim().max(40).default("Tax"),
  rateBps: z.number().int().min(0).max(10_000),
});

/** Sets the display order: ids in the order given get sort 0, 1, 2... */
export async function reorderCategories(db: DB, ids: string[]) {
  for (const [i, id] of ids.entries()) await db.update(s.categories).set({ sort: i }).where(eq(s.categories.id, id));
}

export async function reorderAttributeValues(db: DB, key: string, slugs: string[]) {
  const attr = await db.query.attributes.findFirst({ where: eq(s.attributes.key, key) });
  if (!attr) throw notFound("Attribute not found");
  for (const [i, slug] of slugs.entries())
    await db
      .update(s.attributeValues)
      .set({ sort: i })
      .where(eq(s.attributeValues.id, `${attr.id}:${slug}`));
}
