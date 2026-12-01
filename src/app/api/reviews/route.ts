import { z } from "zod";
import { getDb } from "@/db";
import { getSessionFrom, requireCustomer } from "@/server/auth/session";
import { invalidateCatalog } from "@/server/cache";
import { handle, json, readJson, readQuery, requireDatabase } from "@/server/http";
import { canReview, createReview, reviewInputSchema } from "@/server/reviews/service";
import { enforce } from "@/server/security/rate-limit";

/** GET ?productId= -> can the signed-in customer review this product? */
export const GET = handle(async (req) => {
  requireDatabase();
  const { productId } = readQuery(req, z.object({ productId: z.string().min(1).max(64) }));
  const session = await getSessionFrom(req.headers);
  if (!session) return json({ canReview: false, verifiedBuyer: false, alreadyReviewed: false, signedIn: false });
  return json({ ...(await canReview(getDb(), session.user.id, productId)), signedIn: true });
});

/** Verified buyers only: { productId, rating 1-5, title, body, photos[] (from /api/uploads) }. */
export const POST = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "review", user.id);
  const input = await readJson(req, reviewInputSchema);
  const { review, slug } = await createReview(getDb(), user, input);
  invalidateCatalog(slug);
  return json({ review: { id: review.id, status: review.status } }, { status: 201 });
});
