import { randomInt } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { AppError, conflict } from "../errors";
import { convert, priceOrder, type CouponRejection, type PriceOrderResult } from "../pricing/engine";
import {
  customerCouponUses,
  loadCoupon,
  loadLines,
  loadPricingContext,
  normalizeLines,
  type LoadedLine,
  type MissingLine,
  type RequestedLine,
} from "../pricing/load";
import { chargeCurrencyFor, paymentContext, paymentOptions, type PaymentOption } from "../payments/config";
import { getPlugin } from "../payments/plugins";
import type { CreatePaymentResult } from "../payments/types";
import { addEvent, cancelOrder } from "../orders/service";
import { getSetting } from "../settings";

export const couponMessages: Record<CouponRejection, string> = {
  not_found: "That code doesn't exist",
  inactive: "That code is no longer active",
  not_started: "That code isn't active yet",
  expired: "That code has expired",
  usage_limit: "That code has been fully used",
  customer_limit: "You've already used that code",
  min_subtotal: "Your basket is below this code's minimum",
  not_applicable: "That code doesn't apply to anything in your basket",
  login_required: "Sign in to use that code",
};

type Destination = { country: string; region?: string | null };

type CoreInput = {
  lines: RequestedLine[];
  destination: Destination;
  shippingRateId?: string | null;
  couponCode?: string | null;
  userId: string | null;
  lock?: boolean;
};

/** Loads and prices everything. The one code path for cart, quote and order. */
async function priceCore(db: DB, input: CoreInput) {
  const ctx = await loadPricingContext(db, input.destination.country, input.destination.region);
  const requested = normalizeLines(input.lines, ctx.cfg.inventory.maxQtyPerLine);
  const { lines, missing } = await loadLines(db, requested, { lock: input.lock });
  const sellable = lines.filter((l) => l.available);

  let coupon = undefined as Awaited<ReturnType<typeof loadCoupon>> | undefined;
  let uses: number | null = null;
  if (input.couponCode) {
    coupon = await loadCoupon(db, input.couponCode, { lock: input.lock });
    if (coupon) uses = await customerCouponUses(db, coupon.id, input.userId);
  }
  const priced = priceOrder({
    lines: sellable,
    coupon,
    customerCouponUses: uses,
    shippingRates: ctx.shippingRates,
    shippingRateId: input.shippingRateId,
    tax: ctx.tax,
  });
  return { ctx, lines, sellable, missing, priced, coupon };
}

function presentLines(lines: LoadedLine[], sellable: LoadedLine[], priced: PriceOrderResult) {
  return lines.map((l) => {
    const i = sellable.indexOf(l);
    return {
      variantId: l.variantId,
      productId: l.productId,
      available: l.available,
      qty: l.qty,
      requested: l.requested,
      stock: l.stock,
      unitPrice: l.unitPrice,
      compareAt: l.compareAt ?? undefined,
      lineTotal: l.unitPrice * l.qty,
      discount: i >= 0 ? priced.lineDiscounts[i] : 0,
      variantLabel: l.variantLabel,
      sku: l.sku,
      product: l.product,
    };
  });
}

export type CheckoutQuote = Awaited<ReturnType<typeof quoteCheckout>>;

/** Full checkout preview. Nothing is reserved; prices are re-checked when the order is placed. */
export async function quoteCheckout(
  db: DB,
  input: {
    lines: RequestedLine[];
    destination?: Destination;
    shippingRateId?: string | null;
    couponCode?: string | null;
    currency?: string;
    userId: string | null;
  },
) {
  const storeCfg = await getSetting(db, "store");
  const destination = input.destination ?? { country: storeCfg.country };
  const { ctx, lines, sellable, missing, priced } = await priceCore(db, {
    lines: input.lines,
    destination,
    shippingRateId: input.shippingRateId,
    couponCode: input.couponCode,
    userId: input.userId,
  });
  const base = ctx.cfg.currency.base;
  const enabledCurrencies = Object.keys(ctx.cfg.currency.currencies);
  const display = input.currency && enabledCurrencies.includes(input.currency) ? input.currency : base;
  const rate = ctx.cfg.currency.currencies[display]?.rate ?? 1;
  const payments: PaymentOption[] = sellable.length
    ? await paymentOptions(db, { country: destination.country, totalBase: priced.total, currency: display, baseCurrency: base }, enabledCurrencies)
    : [];

  return {
    lines: presentLines(lines, sellable, priced),
    missing,
    subtotal: priced.subtotal,
    discount: priced.discount,
    shipping: priced.shipping,
    tax: priced.tax,
    total: priced.total,
    weightGrams: priced.weightGrams,
    pricesIncludeTax: ctx.tax.pricesIncludeTax,
    taxEnabled: ctx.tax.enabled,
    coupon: input.couponCode
      ? priced.coupon
        ? { code: priced.coupon.code, ok: true as const, freeShipping: priced.coupon.freeShipping }
        : { code: input.couponCode.toUpperCase(), ok: false as const, error: priced.couponError, message: couponMessages[priced.couponError ?? "not_found"] }
      : null,
    shippingOptions: priced.shippingOptions,
    shippingRateId: priced.shippingRateId,
    noShipping: priced.noShipping,
    paymentOptions: payments,
    currency: { base, display, rate, displayTotal: convert(priced.total, rate) },
    destination,
  };
}

/**
 * Cart summary in the shape the storefront's /api/cart/quote already uses.
 * Shipping is the cheapest rate to the store's own country.
 */
export async function quoteCartSummary(db: DB, requested: RequestedLine[]) {
  const storeCfg = await getSetting(db, "store");
  const { lines, sellable, missing, priced } = await priceCore(db, {
    lines: requested,
    destination: { country: storeCfg.country },
    userId: null,
  });
  return {
    lines: [
      ...presentLines(lines, sellable, priced).map((l) => ({
        variantId: l.variantId,
        available: l.available,
        qty: l.qty,
        requested: l.requested,
        unitPrice: l.unitPrice,
        compareAt: l.compareAt,
        lineTotal: l.lineTotal,
        stock: l.stock,
        product: { slug: l.product.slug, name: l.product.name, brand: l.product.brand, art: l.product.art, optionName: l.product.optionName },
        variantLabel: l.variantLabel,
      })),
      ...missing,
    ],
    subtotal: priced.subtotal,
    shipping: priced.shipping,
    total: priced.subtotal + priced.shipping,
    weightGrams: priced.weightGrams,
  };
}

async function newOrderNumber(db: DB, prefix: string) {
  for (let i = 0; i < 5; i++) {
    const number = `${prefix}${randomInt(10_000_000, 99_999_999)}`;
    const [exists] = await db.select({ id: s.orders.id }).from(s.orders).where(eq(s.orders.number, number)).limit(1);
    if (!exists) return number;
  }
  throw new Error("Could not allocate an order number");
}

export type PlaceOrderArgs = {
  user: { id: string; email: string };
  lines: RequestedLine[];
  address: s.AddressJson;
  shippingRateId: string;
  couponCode?: string | null;
  currency?: string;
  paymentMethod: string;
  idempotencyKey: string;
  expectedTotal?: number;
  customerNote?: string | null;
};

export type PlacedOrder = {
  order: typeof s.orders.$inferSelect;
  /** What the browser should do next. */
  payment: CreatePaymentResult;
  reused: boolean;
};

/**
 * Places an order. Inside one transaction: locks the variant and coupon rows,
 * re-prices everything, checks stock, payment rules and coupon limits, takes the
 * stock, records the coupon use and writes the order. Then asks the payment
 * plugin to start the payment; if that fails the order is cancelled and stock released.
 */
export async function placeOrder(db: DB, args: PlaceOrderArgs): Promise<PlacedOrder> {
  const plugin = getPlugin(args.paymentMethod);
  if (!plugin) throw new AppError("payment_unavailable", "That payment method isn't available");

  const existing = await db.query.orders.findFirst({ where: eq(s.orders.idempotencyKey, args.idempotencyKey) });
  if (existing) {
    if (existing.userId !== args.user.id) throw conflict("idempotency_conflict", "Checkout key already used");
    return { order: existing, payment: await resumePayment(db, existing), reused: true };
  }

  const maintenance = await getSetting(db, "maintenance");
  if (maintenance.enabled) throw new AppError("maintenance", maintenance.message, 503);

  const order = await db.transaction(async (tx) => {
    const { ctx, lines, sellable, missing, priced } = await priceCore(tx, {
      lines: args.lines,
      destination: { country: args.address.country, region: args.address.region },
      shippingRateId: args.shippingRateId,
      couponCode: args.couponCode,
      userId: args.user.id,
      lock: true,
    });

    if (lines.length + missing.length === 0) throw new AppError("empty_cart", "Your basket is empty");
    const short = lines.filter((l) => l.qty < l.requested);
    if (missing.length || short.length) {
      throw conflict("stock_changed", "Some items have sold out or are no longer available. Please review your basket.", {
        missing: missing.map((m) => m.variantId),
        short: short.map((l) => ({ variantId: l.variantId, available: l.qty, requested: l.requested })),
      });
    }
    if (args.couponCode && priced.couponError) {
      throw new AppError("coupon_invalid", couponMessages[priced.couponError], 400, { error: priced.couponError });
    }
    if (priced.noShipping || priced.shippingRateId !== args.shippingRateId) {
      throw new AppError("shipping_unavailable", "That delivery option isn't available for this address");
    }
    if (args.expectedTotal !== undefined && args.expectedTotal !== priced.total) {
      throw conflict("total_changed", "Your total has changed. Please review it before paying.", { total: priced.total });
    }

    const base = ctx.cfg.currency.base;
    const enabledCurrencies = Object.keys(ctx.cfg.currency.currencies);
    const display = args.currency && enabledCurrencies.includes(args.currency) ? args.currency : base;
    const options = await paymentOptions(
      tx,
      { country: args.address.country, totalBase: priced.total, currency: display, baseCurrency: base },
      enabledCurrencies,
    );
    const option = options.find((o) => o.id === plugin.id);
    if (!option || !option.available) {
      throw new AppError("payment_unavailable", option?.reason ?? "That payment method isn't available");
    }
    const chargeCurrency = chargeCurrencyFor(plugin, display, base, enabledCurrencies);
    if (!chargeCurrency) throw new AppError("payment_unavailable", "Not available in this currency");
    const fxRate = ctx.cfg.currency.currencies[chargeCurrency]?.rate ?? (chargeCurrency === base ? 1 : NaN);
    if (!Number.isFinite(fxRate)) throw new AppError("currency_unavailable", "Currency not configured");

    // Take the stock. The WHERE guard means stock can never go below zero, even under a race.
    for (const l of sellable) {
      const [v] = await tx
        .update(s.variants)
        .set({ stock: sql`${s.variants.stock} - ${l.qty}` })
        .where(and(eq(s.variants.id, l.variantId), sql`${s.variants.stock} >= ${l.qty}`))
        .returning({ stock: s.variants.stock });
      if (!v) throw conflict("stock_changed", "An item just sold out. Please review your basket.", { short: [{ variantId: l.variantId }] });
      l.stock = v.stock;
    }

    const orderCfg = await getSetting(tx, "orders");
    const number = await newOrderNumber(tx, orderCfg.numberPrefix);
    const rate = priced.shippingOptions.find((o) => o.id === priced.shippingRateId);
    const [order] = await tx
      .insert(s.orders)
      .values({
        number,
        userId: args.user.id,
        email: args.user.email,
        status: "placed",
        paymentStatus: "unpaid",
        paymentProvider: plugin.id,
        baseCurrency: base,
        subtotal: priced.subtotal,
        discount: priced.discount,
        shipping: priced.shipping,
        tax: priced.tax,
        total: priced.total,
        chargeCurrency,
        chargeTotal: convert(priced.total, fxRate),
        fxRate,
        pricesIncludeTax: ctx.tax.pricesIncludeTax,
        couponId: priced.coupon?.id ?? null,
        couponCode: priced.coupon?.code ?? null,
        shippingAddress: args.address,
        shippingRateId: priced.shippingRateId,
        shippingMethod: rate?.name ?? "",
        weightGrams: priced.weightGrams,
        customerNote: args.customerNote ?? null,
        idempotencyKey: args.idempotencyKey,
      })
      .returning();

    await tx.insert(s.orderItems).values(
      sellable.map((l, i) => ({
        orderId: order.id,
        productId: l.productId,
        variantId: l.variantId,
        categoryId: l.categoryId,
        name: l.product.name,
        variantLabel: l.variantLabel,
        sku: l.sku,
        unitPrice: l.unitPrice,
        qty: l.qty,
        lineTotal: l.unitPrice * l.qty,
        discount: priced.lineDiscounts[i],
      })),
    );
    await tx.insert(s.stockMovements).values(
      sellable.map((l) => ({
        variantId: l.variantId,
        delta: -l.qty,
        stockAfter: l.stock,
        reason: "order" as const,
        orderId: order.id,
        actorUserId: args.user.id,
      })),
    );

    if (priced.coupon) {
      // Re-check the total limit against the locked row, then count this use.
      const [c] = await tx
        .update(s.coupons)
        .set({ usedCount: sql`${s.coupons.usedCount} + 1` })
        .where(and(eq(s.coupons.id, priced.coupon.id), sql`(${s.coupons.usageLimit} is null or ${s.coupons.usedCount} < ${s.coupons.usageLimit})`))
        .returning({ id: s.coupons.id });
      if (!c) throw new AppError("coupon_invalid", couponMessages.usage_limit);
      await tx.insert(s.couponRedemptions).values({
        couponId: priced.coupon.id,
        userId: args.user.id,
        orderId: order.id,
        amount: priced.discount,
      });
    }

    await addEvent(tx, { orderId: order.id, status: "placed", paymentStatus: "unpaid", actor: "customer" });

    // The basket becomes the order.
    const cart = await tx.query.carts.findFirst({ where: eq(s.carts.userId, args.user.id) });
    if (cart) await tx.delete(s.cartItems).where(eq(s.cartItems.cartId, cart.id));

    return order;
  });

  const payment = await startPayment(db, order);
  const fresh = await db.query.orders.findFirst({ where: eq(s.orders.id, order.id) });
  return { order: fresh ?? order, payment, reused: false };
}

function paymentOrder(order: typeof s.orders.$inferSelect, storeName: string) {
  return {
    id: order.id,
    number: order.number,
    email: order.email,
    currency: order.chargeCurrency,
    amount: order.chargeTotal,
    description: `${storeName} order ${order.number}`,
    country: order.shippingAddress.country,
    paymentRef: order.paymentRef,
  };
}

async function startPayment(db: DB, order: typeof s.orders.$inferSelect): Promise<CreatePaymentResult> {
  const plugin = getPlugin(order.paymentProvider)!;
  try {
    const ctx = await paymentContext(db, plugin);
    const result = await plugin.createPayment(paymentOrder(order, ctx.storeName), ctx);
    if (plugin.kind === "online") {
      await db
        .update(s.orders)
        .set({ paymentStatus: "pending", paymentRef: "ref" in result ? (result.ref ?? null) : null })
        .where(eq(s.orders.id, order.id));
    }
    return result;
  } catch (err) {
    console.error(`[checkout] ${plugin.id} createPayment failed for ${order.number}:`, err);
    await cancelOrder(db, order.id, { actor: "system", reason: "Payment could not be started", paymentStatus: "failed" });
    throw new AppError("payment_failed", "We couldn't start the payment. Nothing was charged; please try again.", 502);
  }
}

/** A retried checkout (same idempotency key) gets the same payment page, not a new order. */
async function resumePayment(db: DB, order: typeof s.orders.$inferSelect): Promise<CreatePaymentResult> {
  const plugin = getPlugin(order.paymentProvider);
  if (!plugin || plugin.kind === "offline" || order.paymentStatus === "paid" || order.status === "cancelled") {
    return { type: "none", ref: order.paymentRef ?? undefined };
  }
  const ctx = await paymentContext(db, plugin);
  // Plugins pass our order id as the gateway idempotency key, so this returns the same session.
  return plugin.createPayment(paymentOrder(order, ctx.storeName), ctx);
}

export { paymentOrder };
export type { MissingLine };
