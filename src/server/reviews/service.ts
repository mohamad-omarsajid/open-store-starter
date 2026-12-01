import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { AppError, conflict, forbidden, notFound } from "../errors";
import { getSetting } from "../settings";
import { isSafeImage } from "../site-schema";

export const reviewInputSchema = z.object({
  productId: z.string().min(1).max(64),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).default(""),
  body: z.string().trim().min(1).max(4000),
  // Same rule as site images (https or /uploads/<file>); createReview then requires our own uploads.
  photos: z.array(z.string().trim().max(600).refine(isSafeImage, "Upload photos with the review form")).max(4).default([]),
});

/** A buyer may review a product from an order that was paid or delivered (not cancelled/refunded). */
export async function verifiedOrderFor(db: DB, userId: string, productId: string) {
  const [row] = await db
    .select({ orderId: s.orders.id })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(
      and(
        eq(s.orders.userId, userId),
        eq(s.orderItems.productId, productId),
        inArray(s.orders.status, ["confirmed", "packed", "shipped", "delivered"]),
        sql`(${s.orders.paymentStatus} = 'paid' or ${s.orders.status} = 'delivered')`,
      ),
    )
    .limit(1);
  return row?.orderId ?? null;
}

export async function canReview(db: DB, userId: string, productId: string) {
  const [orderId, existing] = await Promise.all([
    verifiedOrderFor(db, userId, productId),
    db.query.reviews.findFirst({ where: and(eq(s.reviews.productId, productId), eq(s.reviews.userId, userId)) }),
  ]);
  return { canReview: Boolean(orderId) && !existing, verifiedBuyer: Boolean(orderId), alreadyReviewed: Boolean(existing) };
}

/** Keeps the product's average and count in step with approved reviews. */
async function applyToRating(db: DB, productId: string, rating: number, direction: 1 | -1) {
  await db
    .update(s.products)
    .set({
      ratingAvg: sql`case when ${s.products.reviewCount} + ${direction} <= 0 then 0
        else (${s.products.ratingAvg} * ${s.products.reviewCount} + ${direction * rating}) / (${s.products.reviewCount} + ${direction}) end`,
      reviewCount: sql`greatest(${s.products.reviewCount} + ${direction}, 0)`,
    })
    .where(eq(s.products.id, productId));
}

export function allowedPhoto(url: string) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (cloud) return url.startsWith(`https://res.cloudinary.com/${cloud}/`);
  return /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp|avif)$/.test(url);
}

export async function createReview(db: DB, user: { id: string; name: string }, input: z.infer<typeof reviewInputSchema>) {
  const product = await db.query.products.findFirst({ where: and(eq(s.products.id, input.productId), ne(s.products.status, "archived")) });
  if (!product) throw notFound("Product not found");
  const orderId = await verifiedOrderFor(db, user.id, input.productId);
  if (!orderId) throw forbidden("Only customers who bought this can review it", "not_verified_buyer");
  if (input.photos.some((p) => !allowedPhoto(p))) throw new AppError("bad_photo", "Upload photos with the review form", 400);
  const { requireApproval } = await getSetting(db, "reviews");
  const status = requireApproval ? ("pending" as const) : ("approved" as const);
  return db.transaction(async (tx) => {
    const [review] = await tx
      .insert(s.reviews)
      .values({
        productId: input.productId,
        userId: user.id,
        orderId,
        authorName: shortName(user.name),
        rating: input.rating,
        title: input.title,
        body: input.body,
        photos: input.photos,
        status,
      })
      .onConflictDoNothing()
      .returning();
    if (!review) throw conflict("already_reviewed", "You've already reviewed this product");
    if (status === "approved") await applyToRating(tx, input.productId, input.rating, 1);
    return { review, slug: product.slug };
  });
}

/** "Hannah Morris" -> "Hannah M." */
export function shortName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Customer";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** Admin: approve / hide. Customer text is never edited. */
export async function setReviewStatus(db: DB, id: string, status: "approved" | "hidden") {
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(s.reviews).where(eq(s.reviews.id, id)).for("update");
    if (!r) throw notFound("Review not found");
    if (r.status === status) return r;
    if (r.status === "approved") await applyToRating(tx, r.productId, r.rating, -1);
    if (status === "approved") await applyToRating(tx, r.productId, r.rating, 1);
    const [updated] = await tx.update(s.reviews).set({ status }).where(eq(s.reviews.id, id)).returning();
    return updated;
  });
}

export async function replyToReview(db: DB, id: string, reply: string | null) {
  const [r] = await db
    .update(s.reviews)
    .set({ adminReply: reply, adminReplyAt: reply ? new Date() : null })
    .where(eq(s.reviews.id, id))
    .returning();
  if (!r) throw notFound("Review not found");
  return r;
}
