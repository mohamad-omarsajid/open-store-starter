import { getDb } from "@/db";
import { getSessionFrom } from "@/server/auth/session";
import { getCartLines } from "@/server/cart/service";
import { quoteSchema } from "@/server/checkout/schemas";
import { quoteCheckout } from "@/server/checkout/service";
import { getAddress } from "@/server/customers/addresses";
import { handle, json, readJson, requireDatabase } from "@/server/http";
import { enforce, enforceKey } from "@/server/security/rate-limit";

/**
 * Checkout preview: server-calculated subtotal, coupon, shipping options, tax,
 * total and the payment methods allowed for this address and amount.
 * Works for guests (send `lines`) and customers (saved cart is used when `lines` is omitted).
 */
export const POST = handle(async (req) => {
  requireDatabase();
  await enforce(req, "quote");
  const input = await readJson(req, quoteSchema);
  if (input.couponCode) await enforce(req, "coupon");
  const db = getDb();
  const session = await getSessionFrom(req.headers);
  const userId = session?.user.id ?? null;
  if (input.couponCode && userId) await enforceKey("coupon", userId);

  const lines = input.lines ?? (userId ? await getCartLines(db, userId) : []);
  let destination = input.address ? { country: input.address.country, region: input.address.region ?? null } : undefined;
  if (input.addressId && userId) {
    const a = await getAddress(db, userId, input.addressId);
    destination = { country: a.country, region: a.region };
  }
  const quote = await quoteCheckout(db, {
    lines,
    destination,
    shippingRateId: input.shippingRateId,
    couponCode: input.couponCode,
    currency: input.currency,
    userId,
  });
  return json({ ...quote, signedIn: Boolean(userId) });
});
