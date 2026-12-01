import { and, eq, inArray, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { normalizeLines, type RequestedLine } from "../pricing/load";
import { getSetting } from "../settings";

/**
 * Signed-in customers keep their cart and wishlist in the database.
 * Guests keep them on the device; after sign-in the device copy is merged in.
 * Only variant ids and quantities are stored: prices always come from the catalogue.
 */

async function cartId(db: DB, userId: string) {
  const existing = await db.query.carts.findFirst({ where: eq(s.carts.userId, userId) });
  if (existing) return existing.id;
  const [created] = await db.insert(s.carts).values({ userId }).onConflictDoNothing().returning();
  if (created) return created.id;
  const again = await db.query.carts.findFirst({ where: eq(s.carts.userId, userId) });
  return again!.id;
}

export async function getCartLines(db: DB, userId: string): Promise<RequestedLine[]> {
  const cart = await db.query.carts.findFirst({ where: eq(s.carts.userId, userId) });
  if (!cart) return [];
  const items = await db
    .select({ variantId: s.cartItems.variantId, qty: s.cartItems.qty })
    .from(s.cartItems)
    .where(eq(s.cartItems.cartId, cart.id))
    .orderBy(s.cartItems.addedAt);
  return items;
}

/** Only keeps variants that exist; quantities clamped to the store's per-line maximum. */
async function sanitize(db: DB, lines: RequestedLine[]) {
  const inv = await getSetting(db, "inventory");
  const normalized = normalizeLines(lines, inv.maxQtyPerLine);
  if (!normalized.length) return [];
  const known = await db
    .select({ id: s.variants.id })
    .from(s.variants)
    .where(
      inArray(
        s.variants.id,
        normalized.map((l) => l.variantId),
      ),
    );
  const ok = new Set(known.map((k) => k.id));
  return normalized.filter((l) => ok.has(l.variantId));
}

/** Replaces the whole cart (the client sends its full list). */
export async function setCart(db: DB, userId: string, lines: RequestedLine[]) {
  const clean = await sanitize(db, lines);
  return db.transaction(async (tx) => {
    const id = await cartId(tx, userId);
    await tx.delete(s.cartItems).where(eq(s.cartItems.cartId, id));
    if (clean.length) await tx.insert(s.cartItems).values(clean.map((l) => ({ cartId: id, ...l })));
    await tx.update(s.carts).set({ updatedAt: new Date() }).where(eq(s.carts.id, id));
    return clean;
  });
}

/**
 * Merges a guest (device) cart into the account after sign-in. For a line in both,
 * the larger quantity wins, so signing in never doubles an order by surprise.
 */
export async function mergeCart(db: DB, userId: string, guest: RequestedLine[]) {
  const [current, clean] = await Promise.all([getCartLines(db, userId), sanitize(db, guest)]);
  const merged = new Map(current.map((l) => [l.variantId, l.qty]));
  for (const l of clean) merged.set(l.variantId, Math.max(merged.get(l.variantId) ?? 0, l.qty));
  return setCart(
    db,
    userId,
    Array.from(merged, ([variantId, qty]) => ({ variantId, qty })),
  );
}

export async function getWishlist(db: DB, userId: string) {
  const rows = await db
    .select({ productId: s.wishlistItems.productId })
    .from(s.wishlistItems)
    .where(eq(s.wishlistItems.userId, userId))
    .orderBy(s.wishlistItems.createdAt);
  return rows.map((r) => r.productId);
}

async function knownProducts(db: DB, ids: string[]) {
  const unique = Array.from(new Set(ids)).slice(0, 200);
  if (!unique.length) return [];
  const rows = await db.select({ id: s.products.id }).from(s.products).where(inArray(s.products.id, unique));
  const ok = new Set(rows.map((r) => r.id));
  return unique.filter((id) => ok.has(id));
}

export async function setWishlist(db: DB, userId: string, productIds: string[]) {
  const ids = await knownProducts(db, productIds);
  await db.transaction(async (tx) => {
    await tx.delete(s.wishlistItems).where(eq(s.wishlistItems.userId, userId));
    if (ids.length) await tx.insert(s.wishlistItems).values(ids.map((productId) => ({ userId, productId })));
  });
  return ids;
}

export async function toggleWishlist(db: DB, userId: string, productId: string, on: boolean) {
  if (on) {
    const [ok] = await knownProducts(db, [productId]);
    if (ok) await db.insert(s.wishlistItems).values({ userId, productId }).onConflictDoNothing();
  } else {
    await db.delete(s.wishlistItems).where(and(eq(s.wishlistItems.userId, userId), eq(s.wishlistItems.productId, productId)));
  }
  return getWishlist(db, userId);
}

export async function mergeWishlist(db: DB, userId: string, guest: string[]) {
  const ids = await knownProducts(db, guest);
  if (ids.length) {
    await db
      .insert(s.wishlistItems)
      .values(ids.map((productId) => ({ userId, productId })))
      .onConflictDoNothing();
  }
  return getWishlist(db, userId);
}

/** Carts with items, untouched for `hours`, whose owner has not ordered since. */
export async function abandonedCartCount(db: DB, from: Date, to: Date) {
  const [row] = await db
    .execute<{ n: number }>(
      sql`
    select count(*)::int as n from carts c
    where c.updated_at between ${from} and ${to}
      and exists (select 1 from cart_items i where i.cart_id = c.id)
      and not exists (select 1 from orders o where o.user_id = c.user_id and o.created_at >= c.updated_at)
  `,
    )
    .then((r) => (Array.isArray(r) ? r : ((r as { rows: { n: number }[] }).rows ?? [])));
  return row?.n ?? 0;
}

// ---------------------------------------------------------------------------
// Guest carts (anonymous snapshots for the abandoned-cart report)
// ---------------------------------------------------------------------------

export const GUEST_CART_COOKIE = "store_cid";
export const isGuestCartId = (v: string | undefined | null): v is string => Boolean(v && /^[A-Za-z0-9_-]{20,40}$/.test(v));

/** Upserts the latest priced guest cart. Empty carts are kept at subtotal 0 (not abandoned). */
export async function recordGuestCart(db: DB, id: string, lines: RequestedLine[], subtotal: number) {
  const itemCount = lines.reduce((n, l) => n + l.qty, 0);
  await db
    .insert(s.guestCarts)
    .values({ id, lines, subtotal, itemCount })
    .onConflictDoUpdate({
      target: s.guestCarts.id,
      set: { lines, subtotal, itemCount, updatedAt: new Date() },
      // A converted cart stays converted; a new cart on the same device starts fresh after an order.
      setWhere: sql`${s.guestCarts.convertedOrderId} is null`,
    });
}

/** After sign-in the account cart counts instead (avoids counting the same basket twice). */
export async function linkGuestCart(db: DB, id: string, userId: string) {
  await db.update(s.guestCarts).set({ userId }).where(eq(s.guestCarts.id, id));
}

export async function convertGuestCart(db: DB, id: string, orderId: string, userId: string) {
  await db.update(s.guestCarts).set({ convertedOrderId: orderId, userId }).where(eq(s.guestCarts.id, id));
}

/** Deletes guest cart snapshots older than `days` (privacy: keep only what the report needs). */
export async function purgeGuestCarts(db: DB, days = 60) {
  const r = await db
    .delete(s.guestCarts)
    .where(sql`${s.guestCarts.updatedAt} < now() - make_interval(days => ${days})`)
    .returning({ id: s.guestCarts.id });
  return r.length;
}

/** Consent withdrawn: forget this device's cart snapshot now. */
export async function deleteGuestCart(db: DB, id: string) {
  await db.delete(s.guestCarts).where(eq(s.guestCarts.id, id));
}
