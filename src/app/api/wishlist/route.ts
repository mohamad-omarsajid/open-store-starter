import { z } from "zod";
import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { getWishlist, setWishlist, toggleWishlist } from "@/server/cart/service";
import { handle, json, readJson, requireDatabase } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

export const GET = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  return json({ productIds: await getWishlist(getDb(), user.id) });
});

/** Replace the whole list. */
export const PUT = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "write", user.id);
  const body = await readJson(req, z.object({ productIds: z.array(z.string().min(1).max(64)).max(200) }));
  return json({ productIds: await setWishlist(getDb(), user.id, body.productIds) });
});

/** Toggle one product: { productId, on }. */
export const POST = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "write", user.id);
  const body = await readJson(req, z.object({ productId: z.string().min(1).max(64), on: z.boolean() }));
  return json({ productIds: await toggleWishlist(getDb(), user.id, body.productId, body.on) });
});
