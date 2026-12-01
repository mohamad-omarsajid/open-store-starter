import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { GUEST_CART_COOKIE, convertGuestCart, getCartLines, isGuestCartId } from "@/server/cart/service";
import { placeOrderSchema } from "@/server/checkout/schemas";
import { and, count, eq, inArray } from "drizzle-orm";
import * as s from "@/db/schema";
import { placeOrder } from "@/server/checkout/service";
import { getAddress, saveAddress, toAddressJson } from "@/server/customers/addresses";
import { AppError } from "@/server/errors";
import { clientIp, handle, json, readCookie, readJson, requireDatabase } from "@/server/http";
import { invalidateCatalog } from "@/server/cache";
import { notifyOrder } from "@/server/orders/notify";
import { orderReturnUrl } from "@/server/payments/urls";
import { appUrl } from "@/server/payments/config";
import { enforce } from "@/server/security/rate-limit";
import { verifyTurnstile } from "@/server/security/turnstile";

/**
 * Places the order from the customer's saved cart (login required: the login gate
 * is here). Everything is re-priced and re-checked on the server in one transaction.
 *
 * Response `next`:
 *  - { type: "redirect", url }  -> send the browser to the gateway (Stripe/PayPal)
 *  - { type: "none", url }      -> offline payment (COD): go to the confirmation page
 */
export const POST = handle(async (req) => {
  requireDatabase();
  await enforce(req, "checkout");
  const { user } = await requireCustomer(req.headers);
  const input = await readJson(req, placeOrderSchema);
  await verifyTurnstile(input.turnstileToken, clientIp(req));
  const db = getDb();

  let address;
  if (input.addressId) address = toAddressJson(await getAddress(db, user.id, input.addressId));
  else if (input.address) {
    address = { ...input.address, line2: input.address.line2 ?? null, region: input.address.region ?? null, phone: input.address.phone ?? null };
    if (input.saveAddress) await saveAddress(db, user.id, input.address);
  } else throw new AppError("address_required", "Add a delivery address", 400);

  // Unpaid orders hold stock. Cash-on-delivery ones never expire, so cap how many one
  // account can have open at once (MAX_OPEN_UNPAID_ORDERS, default 3). A retry of the
  // same order (same idempotency key) is always allowed.
  const retry = await db.query.orders.findFirst({ where: and(eq(s.orders.userId, user.id), eq(s.orders.idempotencyKey, input.idempotencyKey)) });
  if (!retry) {
    const max = Math.max(1, Number(process.env.MAX_OPEN_UNPAID_ORDERS ?? 3) || 3);
    const [{ n }] = await db
      .select({ n: count() })
      .from(s.orders)
      .where(and(eq(s.orders.userId, user.id), inArray(s.orders.paymentStatus, ["unpaid", "pending"]), inArray(s.orders.status, ["placed", "confirmed", "packed"])));
    if (n >= max) {
      throw new AppError("too_many_open_orders", `You already have ${n} orders waiting for payment. Pay for or cancel one before placing another.`, 429);
    }
  }

  const lines = await getCartLines(db, user.id);
  const placed = await placeOrder(db, {
    user: { id: user.id, email: user.email },
    lines,
    address,
    shippingRateId: input.shippingRateId,
    couponCode: input.couponCode,
    currency: input.currency,
    paymentMethod: input.paymentMethod,
    idempotencyKey: input.idempotencyKey,
    expectedTotal: input.expectedTotal,
    customerNote: input.customerNote,
  });

  if (!placed.reused) {
    const cid = readCookie(req, GUEST_CART_COOKIE);
    if (isGuestCartId(cid)) await convertGuestCart(db, cid, placed.order.id, user.id).catch(() => undefined);
    invalidateCatalog();
    await notifyOrder(db, placed.order.id);
  }
  const confirmation = orderReturnUrl(appUrl(), placed.order.number);
  const next =
    placed.payment.type === "redirect"
      ? { type: "redirect" as const, url: placed.payment.url }
      : placed.payment.type === "client_secret"
        ? { type: "client_secret" as const, clientSecret: placed.payment.clientSecret, url: confirmation }
        : { type: "none" as const, url: confirmation };
  return json({
    order: {
      number: placed.order.number,
      status: placed.order.status,
      paymentStatus: placed.order.paymentStatus,
      paymentMethod: placed.order.paymentProvider,
      total: placed.order.total,
      currency: placed.order.baseCurrency,
      chargeTotal: placed.order.chargeTotal,
      chargeCurrency: placed.order.chargeCurrency,
    },
    next,
  });
});
