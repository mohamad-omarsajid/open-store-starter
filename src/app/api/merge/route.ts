import { z } from "zod";
import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { GUEST_CART_COOKIE, isGuestCartId, linkGuestCart, mergeCart, mergeWishlist } from "@/server/cart/service";
import { lineSchema } from "@/server/checkout/schemas";
import { handle, json, readCookie, readJson, requireDatabase } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

/**
 * Call once right after sign-in with the device's guest cart and wishlist.
 * Returns the merged account copies; the browser should then use these.
 */
export const POST = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "write", user.id);
  const body = await readJson(
    req,
    z.object({
      cart: z.array(lineSchema).max(50).default([]),
      wishlist: z.array(z.string().min(1).max(64)).max(200).default([]),
    }),
  );
  const db = getDb();
  const cid = readCookie(req, GUEST_CART_COOKIE);
  if (isGuestCartId(cid)) await linkGuestCart(db, cid, user.id);
  const [cart, wishlist] = [await mergeCart(db, user.id, body.cart), await mergeWishlist(db, user.id, body.wishlist)];
  return json({ cart, wishlist });
});
