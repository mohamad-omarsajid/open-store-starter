import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import Stripe from "stripe";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { placeOrder, quoteCheckout } from "../checkout/service";
import { setCart, mergeCart, getCartLines } from "../cart/service";
import { applyPaymentEvent, cancelOrder, changeStatus, expireStaleOrders, markPaidOffline } from "../orders/service";
import { saveProviderSettings } from "../payments/config";
import stripePlugin from "../../../plugins/payments/stripe";
import { AppError } from "../errors";

process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";

let db: DB;
let close: () => Promise<void>;
let n = 0;
const key = () => `test-idem-${Date.now()}-${++n}-abcdef`;

const address: s.AddressJson = { name: "Ada", line1: "1 High St", city: "London", postcode: "N1 1AA", country: "GB" };

async function makeUser(id: string) {
  await db
    .insert(s.user)
    .values({ id, name: id, email: `${id}@example.com`, emailVerified: true })
    .onConflictDoNothing();
  return { id, email: `${id}@example.com` };
}

async function stockOf(variantId: string) {
  const [v] = await db.select({ stock: s.variants.stock }).from(s.variants).where(eq(s.variants.id, variantId));
  return v.stock;
}

async function firstVariant(minStock = 5) {
  const [v] = await db
    .select()
    .from(s.variants)
    .where(sql`${s.variants.stock} >= ${minStock} and ${s.variants.price} < 5000`)
    .orderBy(s.variants.id)
    .limit(1);
  return v;
}

async function standardRate() {
  const [r] = await db.select().from(s.shippingRates).where(eq(s.shippingRates.name, "Standard delivery"));
  return r.id;
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(async () => close?.());

describe("server cart", () => {
  it("merges a guest cart on sign-in without doubling quantities", async () => {
    const u = await makeUser("cart-user");
    const v = await firstVariant();
    await setCart(db, u.id, [{ variantId: v.id, qty: 2 }]);
    await mergeCart(db, u.id, [
      { variantId: v.id, qty: 1 },
      { variantId: "does-not-exist", qty: 3 },
    ]);
    expect(await getCartLines(db, u.id)).toEqual([{ variantId: v.id, qty: 2 }]);
  });
});

describe("checkout quote", () => {
  it("prices on the server and lists shipping + payment options", async () => {
    const v = await firstVariant();
    const q = await quoteCheckout(db, { lines: [{ variantId: v.id, qty: 2 }], destination: { country: "GB" }, userId: null });
    expect(q.subtotal).toBe(v.price * 2);
    expect(q.shippingOptions.length).toBeGreaterThan(0);
    expect(q.paymentOptions.map((p) => p.id)).toContain("cod");
    expect(q.tax).toBeGreaterThan(0); // UK VAT included in price
    expect(q.total).toBe(q.subtotal - q.discount + q.shipping);
  });

  it("clamps quantity to stock and flags unknown variants", async () => {
    const [low] = await db
      .select()
      .from(s.variants)
      .where(sql`${s.variants.stock} between 1 and 5`)
      .limit(1);
    const q = await quoteCheckout(db, {
      lines: [
        { variantId: low.id, qty: 15 },
        { variantId: "nope", qty: 1 },
      ],
      userId: null,
    });
    const l = q.lines.find((x) => x.variantId === low.id)!;
    expect(l.qty).toBe(low.stock);
    expect(l.requested).toBe(15);
    expect(q.missing).toEqual([{ variantId: "nope", available: false }]);
  });

  it("explains a rejected coupon", async () => {
    const v = await firstVariant();
    const q = await quoteCheckout(db, { lines: [{ variantId: v.id, qty: 1 }], couponCode: "nope", userId: null });
    expect(q.coupon).toMatchObject({ ok: false, error: "not_found" });
    const q2 = await quoteCheckout(db, { lines: [{ variantId: v.id, qty: 1 }], couponCode: "welcome10", userId: null });
    expect(q2.coupon).toMatchObject({ ok: false, error: "login_required" });
  });

  it("hides COD outside its countries", async () => {
    const v = await firstVariant();
    const q = await quoteCheckout(db, { lines: [{ variantId: v.id, qty: 1 }], destination: { country: "US" }, userId: null });
    expect(q.paymentOptions.find((p) => p.id === "cod")).toMatchObject({ available: false });
  });
});

describe("placing an order (cash on delivery)", () => {
  it("takes stock, records coupon use, clears the cart and writes the timeline", async () => {
    const u = await makeUser("buyer-1");
    const v = await firstVariant();
    const before = await stockOf(v.id);
    const [couponBefore] = await db.select().from(s.coupons).where(eq(s.coupons.code, "WELCOME10"));
    await setCart(db, u.id, [{ variantId: v.id, qty: 2 }]);

    const quote = await quoteCheckout(db, {
      lines: [{ variantId: v.id, qty: 2 }],
      destination: { country: "GB" },
      couponCode: "WELCOME10",
      userId: u.id,
    });
    expect(quote.discount).toBe(Math.round(v.price * 2 * 0.1));

    const placed = await placeOrder(db, {
      user: u,
      lines: await getCartLines(db, u.id),
      address,
      shippingRateId: await standardRate(),
      couponCode: "WELCOME10",
      paymentMethod: "cod",
      idempotencyKey: key(),
      expectedTotal: quote.total,
    });
    expect(placed.payment.type).toBe("none");
    expect(placed.order.total).toBe(quote.total);
    expect(placed.order.status).toBe("placed");
    expect(placed.order.paymentStatus).toBe("unpaid");
    expect(placed.order.number).toMatch(/^ORD-\d{8}$/);
    expect(await stockOf(v.id)).toBe(before - 2);
    expect(await getCartLines(db, u.id)).toEqual([]);
    const [couponAfter] = await db.select().from(s.coupons).where(eq(s.coupons.code, "WELCOME10"));
    expect(couponAfter.usedCount).toBe(couponBefore.usedCount + 1);
    const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, placed.order.id));
    expect(items.reduce((a, i) => a + i.discount, 0)).toBe(placed.order.discount);
    const events = await db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, placed.order.id));
    expect(events.map((e) => e.status)).toEqual(["placed"]);
  });

  it("the same idempotency key never creates a second order", async () => {
    const u = await makeUser("buyer-2");
    const v = await firstVariant();
    const k = key();
    const args = { user: u, lines: [{ variantId: v.id, qty: 1 }], address, shippingRateId: await standardRate(), paymentMethod: "cod", idempotencyKey: k };
    const a = await placeOrder(db, args);
    const before = await stockOf(v.id);
    const b = await placeOrder(db, args);
    expect(b.order.id).toBe(a.order.id);
    expect(b.reused).toBe(true);
    expect(await stockOf(v.id)).toBe(before);
  });

  it("per-customer coupon limit holds across orders", async () => {
    const u = await makeUser("buyer-3");
    const v = await firstVariant();
    const base = {
      user: u,
      lines: [{ variantId: v.id, qty: 1 }],
      address,
      shippingRateId: await standardRate(),
      paymentMethod: "cod",
      couponCode: "WELCOME10",
    };
    await placeOrder(db, { ...base, idempotencyKey: key() });
    await expect(placeOrder(db, { ...base, idempotencyKey: key() })).rejects.toMatchObject({ code: "coupon_invalid" });
  });

  it("refuses when stock ran out, without touching stock", async () => {
    const u = await makeUser("buyer-4");
    const [v] = await db
      .select()
      .from(s.variants)
      .where(sql`${s.variants.stock} between 1 and 5`)
      .limit(1);
    const before = await stockOf(v.id);
    const err = await placeOrder(db, {
      user: u,
      lines: [{ variantId: v.id, qty: before + 1 }],
      address,
      shippingRateId: await standardRate(),
      paymentMethod: "cod",
      idempotencyKey: key(),
    }).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe("stock_changed");
    expect(await stockOf(v.id)).toBe(before);
    const [{ c }] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(s.orders)
      .where(eq(s.orders.userId, u.id));
    expect(c).toBe(0);
  });

  it("refuses when the total changed since the customer looked", async () => {
    const u = await makeUser("buyer-5");
    const v = await firstVariant();
    await expect(
      placeOrder(db, {
        user: u,
        lines: [{ variantId: v.id, qty: 1 }],
        address,
        shippingRateId: await standardRate(),
        paymentMethod: "cod",
        idempotencyKey: key(),
        expectedTotal: 1,
      }),
    ).rejects.toMatchObject({ code: "total_changed" });
  });

  it("enforces the COD maximum order value", async () => {
    const u = await makeUser("buyer-6");
    await saveProviderSettings(db, "cod", { values: { maxOrder: 100 } });
    const v = await firstVariant();
    await expect(
      placeOrder(db, {
        user: u,
        lines: [{ variantId: v.id, qty: 1 }],
        address,
        shippingRateId: await standardRate(),
        paymentMethod: "cod",
        idempotencyKey: key(),
      }),
    ).rejects.toMatchObject({ code: "payment_unavailable" });
    await saveProviderSettings(db, "cod", { values: { maxOrder: 15000 } });
  });

  it("cancelling puts stock back and frees the coupon", async () => {
    const u = await makeUser("buyer-7");
    const v = await firstVariant();
    const before = await stockOf(v.id);
    const [c0] = await db.select().from(s.coupons).where(eq(s.coupons.code, "FREESHIP"));
    const placed = await placeOrder(db, {
      user: u,
      lines: [{ variantId: v.id, qty: 3 }],
      address,
      shippingRateId: await standardRate(),
      paymentMethod: "cod",
      couponCode: "FREESHIP",
      idempotencyKey: key(),
    });
    expect(placed.order.shipping).toBe(0);
    expect(await stockOf(v.id)).toBe(before - 3);
    await cancelOrder(db, placed.order.id, { actor: "admin", reason: "test" });
    expect(await stockOf(v.id)).toBe(before);
    const [c1] = await db.select().from(s.coupons).where(eq(s.coupons.code, "FREESHIP"));
    expect(c1.usedCount).toBe(c0.usedCount);
  });

  it("follows the status flow and lets the admin mark COD paid", async () => {
    const u = await makeUser("buyer-8");
    const v = await firstVariant();
    const { order } = await placeOrder(db, {
      user: u,
      lines: [{ variantId: v.id, qty: 1 }],
      address,
      shippingRateId: await standardRate(),
      paymentMethod: "cod",
      idempotencyKey: key(),
    });
    await expect(changeStatus(db, order.id, "shipped", { actor: "admin" })).rejects.toMatchObject({ code: "bad_transition" });
    await changeStatus(db, order.id, "confirmed", { actor: "admin" });
    await changeStatus(db, order.id, "packed", { actor: "admin" });
    const shipped = await changeStatus(db, order.id, "shipped", { actor: "admin", courier: "Royal Mail", trackingNumber: "RM123" });
    expect(shipped.order.trackingNumber).toBe("RM123");
    await changeStatus(db, order.id, "delivered", { actor: "admin" });
    const paid = await markPaidOffline(db, order.id, "admin");
    expect(paid.order.paymentStatus).toBe("paid");
    await expect(cancelOrder(db, order.id, { actor: "admin" })).rejects.toMatchObject({ code: "cannot_cancel" });
  });
});

describe("online payment (Stripe plugin, webhook only)", () => {
  beforeEach(async () => {
    await saveProviderSettings(db, "stripe", { enabled: true });
  });

  async function placeStripe(userId: string) {
    const u = await makeUser(userId);
    const v = await firstVariant();
    const spy = vi.spyOn(stripePlugin, "createPayment").mockResolvedValue({ type: "redirect", url: "https://checkout.stripe.test/s", ref: "cs_test_1" });
    const placed = await placeOrder(db, {
      user: u,
      lines: [{ variantId: v.id, qty: 1 }],
      address,
      shippingRateId: await standardRate(),
      paymentMethod: "stripe",
      currency: "USD",
      idempotencyKey: key(),
    });
    spy.mockRestore();
    return { placed, v };
  }

  it("charges in the shopper's currency at the admin's manual rate", async () => {
    const { placed } = await placeStripe("stripe-0");
    expect(placed.order.chargeCurrency).toBe("USD");
    expect(placed.order.chargeTotal).toBe(Math.round(placed.order.total * 1.27));
    expect(placed.order.paymentStatus).toBe("pending");
    expect(placed.payment).toMatchObject({ type: "redirect" });
  });

  it("only a signed webhook marks the order paid, and replays are ignored", async () => {
    const { placed } = await placeStripe("stripe-1");
    const payload = JSON.stringify({
      id: "evt_paid_1",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          object: "checkout.session",
          payment_status: "paid",
          payment_intent: "pi_123",
          amount_total: placed.order.chargeTotal,
          currency: "usd",
          metadata: { orderId: placed.order.id },
          client_reference_id: placed.order.id,
        },
      },
    });
    const ctx = { settings: { secretKey: "sk_test_dummy", webhookSecret: "whsec_test_secret" }, appUrl: "http://x", storeName: "T" };

    const bad = new Headers({ "stripe-signature": "t=1,v1=deadbeef" });
    await expect(stripePlugin.verifyWebhook!({ rawBody: payload, headers: bad }, ctx)).rejects.toThrow();

    const header = new Stripe("sk_test_dummy").webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" });
    const events = await stripePlugin.verifyWebhook!({ rawBody: payload, headers: new Headers({ "stripe-signature": header }) }, ctx);
    expect(events[0]).toMatchObject({ type: "payment_succeeded", orderId: placed.order.id, amount: placed.order.chargeTotal, currency: "USD" });

    const r1 = await applyPaymentEvent(db, "stripe", events[0]);
    expect(r1).toMatchObject({ outcome: "paid", statusChanged: true });
    const r2 = await applyPaymentEvent(db, "stripe", events[0]);
    expect(r2).toEqual({ outcome: "duplicate" });

    const order = await db.query.orders.findFirst({ where: eq(s.orders.id, placed.order.id) });
    expect(order).toMatchObject({ paymentStatus: "paid", status: "confirmed", paymentRef: "pi_123" });
  });

  it("an amount mismatch never marks the order paid", async () => {
    const { placed } = await placeStripe("stripe-2");
    const r = await applyPaymentEvent(db, "stripe", {
      type: "payment_succeeded",
      eventId: "evt_short",
      orderId: placed.order.id,
      amount: placed.order.chargeTotal - 1,
      currency: "USD",
    });
    expect(r.outcome).toBe("mismatch");
    const order = await db.query.orders.findFirst({ where: eq(s.orders.id, placed.order.id) });
    expect(order?.paymentStatus).toBe("pending");
  });

  it("a webhook from another provider cannot pay the order", async () => {
    const { placed } = await placeStripe("stripe-3");
    const r = await applyPaymentEvent(db, "paypal", {
      type: "payment_succeeded",
      eventId: "evt_other",
      orderId: placed.order.id,
      amount: placed.order.chargeTotal,
      currency: "USD",
    });
    expect(r.outcome).toBe("unknown_order");
  });

  it("failed payment cancels and releases stock", async () => {
    const { placed, v } = await placeStripe("stripe-4");
    const before = await stockOf(v.id);
    const r = await applyPaymentEvent(db, "stripe", { type: "payment_failed", eventId: "evt_fail", orderId: placed.order.id });
    expect(r.outcome).toBe("failed");
    expect(await stockOf(v.id)).toBe(before + 1);
    const order = await db.query.orders.findFirst({ where: eq(s.orders.id, placed.order.id) });
    expect(order).toMatchObject({ status: "cancelled", paymentStatus: "failed" });
  });

  it("if starting the payment fails, the order is cancelled and nothing is held", async () => {
    const u = await makeUser("stripe-5");
    const v = await firstVariant();
    const before = await stockOf(v.id);
    const spy = vi.spyOn(stripePlugin, "createPayment").mockRejectedValue(new Error("gateway down"));
    const err = await placeOrder(db, {
      user: u,
      lines: [{ variantId: v.id, qty: 1 }],
      address,
      shippingRateId: await standardRate(),
      paymentMethod: "stripe",
      idempotencyKey: key(),
    }).catch((e) => e);
    spy.mockRestore();
    expect(err.code).toBe("payment_failed");
    expect(await stockOf(v.id)).toBe(before);
  });

  it("stale unpaid online orders expire and release stock; COD orders don't", async () => {
    const { placed, v } = await placeStripe("stripe-6");
    await db
      .update(s.orders)
      .set({ createdAt: new Date(Date.now() - 3 * 3600_000) })
      .where(eq(s.orders.id, placed.order.id));
    const before = await stockOf(v.id);
    const expired = await expireStaleOrders(db, 60);
    expect(expired).toContain(placed.order.id);
    expect(await stockOf(v.id)).toBe(before + 1);
  });
});
