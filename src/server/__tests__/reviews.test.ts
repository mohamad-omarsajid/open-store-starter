import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { placeOrder } from "../checkout/service";
import { changeStatus } from "../orders/service";
import { canReview, createReview, replyToReview, setReviewStatus } from "../reviews/service";
import { listReviews } from "../admin/catalog-admin";
import { getProduct } from "../catalog/queries";
import { updateSetting } from "../settings";
import type { StoreReview } from "../catalog/queries";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

describe("verified-buyer reviews, photos and moderation", () => {
  it("runs the whole flow", async () => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    await db.insert(s.user).values({ id: "rv", name: "Sara Khan", email: "rv@example.com", emailVerified: true });
    const [v] = await db
      .select()
      .from(s.variants)
      .where(sql`${s.variants.stock} >= 2`)
      .orderBy(sql`${s.variants.stock} desc`)
      .limit(1);
    const [rate] = await db.select().from(s.shippingRates).where(eq(s.shippingRates.name, "Standard delivery"));
    const { order } = await placeOrder(db, {
      user: { id: "rv", email: "rv@example.com" },
      lines: [{ variantId: v.id, qty: 1 }],
      address: { name: "Sara Khan", line1: "1 St", city: "Leeds", postcode: "LS1", country: "GB" },
      shippingRateId: rate.id,
      paymentMethod: "cod",
      idempotencyKey: "review-flow-key-000001",
    });
    const input = { productId: v.productId, rating: 4, title: "Good fit", body: "True to size.", photos: ["/uploads/" + "a".repeat(32) + ".jpg"] };

    // Placed but not delivered/paid: not a verified buyer yet.
    expect((await canReview(db, "rv", v.productId)).canReview).toBe(false);
    for (const st of ["confirmed", "packed", "shipped", "delivered"] as const) await changeStatus(db, order.id, st, { actor: "admin" });
    expect((await canReview(db, "rv", v.productId)).canReview).toBe(true);

    // Photos must be our own uploads.
    await expect(createReview(db, { id: "rv", name: "Sara Khan" }, { ...input, photos: ["https://evil.example/x.jpg"] })).rejects.toMatchObject({
      code: "bad_photo",
    });

    // With approval switched on, the review waits and is not shown.
    await updateSetting(db, "reviews", { requireApproval: true });
    const before = (await getProduct(db, (await db.query.products.findFirst({ where: eq(s.products.id, v.productId) }))!.slug))!;
    const { review } = await createReview(db, { id: "rv", name: "Sara Khan" }, input);
    expect(review.status).toBe("pending");
    const pending = await listReviews(db, { status: "pending", page: 1, pageSize: 50 });
    expect(pending.map((r) => r.review.id)).toContain(review.id);
    let p = (await getProduct(db, before.slug))!;
    expect(p.reviews.find((r) => r.id === review.id)).toBeUndefined();
    expect(p.reviewCount).toBe(before.reviewCount);

    // Approve + reply: shown with photos, reply and the verified flag; rating updated.
    await setReviewStatus(db, review.id, "approved");
    await replyToReview(db, review.id, "Thanks Sara!");
    p = (await getProduct(db, before.slug))!;
    const shown = p.reviews.find((r) => r.id === review.id) as StoreReview;
    expect(shown).toMatchObject({ author: "Sara K.", rating: 4, photos: input.photos, reply: "Thanks Sara!", verified: true });
    expect(p.reviewCount).toBe(before.reviewCount + 1);

    // Hiding removes it again; the customer's text is never edited.
    await setReviewStatus(db, review.id, "hidden");
    p = (await getProduct(db, before.slug))!;
    expect(p.reviews.find((r) => r.id === review.id)).toBeUndefined();
    const stored = await db.query.reviews.findFirst({ where: eq(s.reviews.id, review.id) });
    expect(stored!.body).toBe("True to size.");
    await updateSetting(db, "reviews", { requireApproval: false });
  });
});
