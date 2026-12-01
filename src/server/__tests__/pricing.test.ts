import { describe, expect, it } from "vitest";
import {
  allocate,
  checkCoupon,
  priceOrder,
  shippingPrice,
  taxOn,
  type CouponInput,
  type PricedLine,
  type ShippingRateInput,
  type TaxInput,
} from "../pricing/engine";
import { parsePriceQuery } from "../search/text";

const line = (over: Partial<PricedLine> = {}): PricedLine => ({
  variantId: "v1",
  productId: "p1",
  categoryId: "audio",
  unitPrice: 1000,
  qty: 1,
  weightGrams: 500,
  ...over,
});

const coupon = (over: Partial<CouponInput> = {}): CouponInput => ({
  id: "c1",
  code: "SAVE",
  type: "percent",
  value: 10,
  minSubtotal: 0,
  startsAt: null,
  endsAt: null,
  usageLimit: null,
  perCustomerLimit: null,
  usedCount: 0,
  productIds: [],
  categoryIds: [],
  active: true,
  ...over,
});

const flat: ShippingRateInput = {
  id: "std",
  name: "Standard",
  type: "flat",
  price: 395,
  perKg: 0,
  freeOver: 3500,
  minWeightGrams: null,
  maxWeightGrams: null,
  etaDays: "2-4",
};
const express: ShippingRateInput = { ...flat, id: "exp", name: "Express", price: 890, freeOver: null };
const noTax: TaxInput = { enabled: false, pricesIncludeTax: true, taxShipping: true, rateBps: 0 };
const vatIncl: TaxInput = { enabled: true, pricesIncludeTax: true, taxShipping: true, rateBps: 2000 };
const vatExcl: TaxInput = { enabled: true, pricesIncludeTax: false, taxShipping: false, rateBps: 2000 };

const now = new Date("2026-11-30T12:00:00Z");

describe("pricing engine", () => {
  it("adds up lines, picks the cheapest shipping by default", () => {
    const r = priceOrder({ lines: [line({ qty: 2 }), line({ variantId: "v2", unitPrice: 250 })], shippingRates: [express, flat], tax: noTax });
    expect(r.subtotal).toBe(2250);
    expect(r.shipping).toBe(395);
    expect(r.shippingRateId).toBe("std");
    expect(r.total).toBe(2645);
  });

  it("honours the chosen shipping rate", () => {
    const r = priceOrder({ lines: [line()], shippingRates: [flat, express], shippingRateId: "exp", tax: noTax });
    expect(r.shipping).toBe(890);
    expect(r.total).toBe(1890);
  });

  it("free shipping threshold uses the discounted subtotal", () => {
    const lines = [line({ unitPrice: 3600 })];
    expect(priceOrder({ lines, shippingRates: [flat], tax: noTax }).shipping).toBe(0);
    const r = priceOrder({ lines, coupon: coupon({ value: 10 }), customerCouponUses: 0, now, shippingRates: [flat], tax: noTax });
    expect(r.discount).toBe(360);
    expect(r.shipping).toBe(395); // 3240 < 3500
  });

  it("weight-based rates charge per started kilogram and respect weight bands", () => {
    const w: ShippingRateInput = { ...flat, type: "weight", price: 999, perKg: 400, freeOver: null, maxWeightGrams: 5000 };
    expect(shippingPrice(w, 1, 0)).toBe(1399);
    expect(shippingPrice(w, 2001, 0)).toBe(999 + 3 * 400);
    expect(shippingPrice(w, 6000, 0)).toBeNull();
  });

  it("reports no shipping when nothing ships to the address", () => {
    const r = priceOrder({ lines: [line()], shippingRates: [], tax: noTax });
    expect(r.noShipping).toBe(true);
  });

  it("empty cart costs nothing", () => {
    const r = priceOrder({ lines: [], shippingRates: [flat], tax: vatIncl });
    expect(r.total).toBe(0);
    expect(r.shipping).toBe(0);
  });

  it("extracts VAT from tax-inclusive prices without changing the total", () => {
    const r = priceOrder({ lines: [line({ unitPrice: 1200 })], shippingRates: [{ ...flat, freeOver: null, price: 0 }], tax: vatIncl });
    expect(r.tax).toBe(200);
    expect(r.total).toBe(1200);
  });

  it("adds tax on top when prices exclude it (shipping untaxed if configured)", () => {
    const r = priceOrder({ lines: [line({ unitPrice: 1000 })], shippingRates: [express], tax: vatExcl });
    expect(r.tax).toBe(200);
    expect(r.total).toBe(1000 + 890 + 200);
  });

  it("taxOn rounds to the nearest minor unit", () => {
    expect(taxOn(999, 2000, true)).toBe(167);
    expect(taxOn(999, 2000, false)).toBe(200);
    expect(taxOn(500, 0, false)).toBe(0);
  });
});

describe("coupons", () => {
  const lines = [line({ unitPrice: 2000 }), line({ variantId: "v2", productId: "p2", categoryId: "bags", unitPrice: 1000 })];

  it("percent off the whole basket", () => {
    const r = priceOrder({ lines, coupon: coupon({ value: 15 }), customerCouponUses: 0, now, shippingRates: [flat], tax: noTax });
    expect(r.discount).toBe(450);
    expect(r.lineDiscounts).toEqual([300, 150]);
    expect(r.couponError).toBeNull();
  });

  it("fixed amount never exceeds the eligible subtotal", () => {
    const r = priceOrder({ lines: [line({ unitPrice: 500 })], coupon: coupon({ type: "fixed", value: 2000 }), now, shippingRates: [flat], tax: noTax });
    expect(r.discount).toBe(500);
    expect(r.total).toBe(395);
  });

  it("free shipping coupon zeroes every shipping option", () => {
    const r = priceOrder({
      lines,
      coupon: coupon({ type: "free_shipping", value: 0 }),
      now,
      shippingRates: [flat, express],
      shippingRateId: "exp",
      tax: noTax,
    });
    expect(r.discount).toBe(0);
    expect(r.shipping).toBe(0);
    expect(r.shippingOptions.every((o) => o.free)).toBe(true);
  });

  it("scoped to a category only discounts matching lines", () => {
    const r = priceOrder({ lines, coupon: coupon({ value: 50, categoryIds: ["bags"] }), now, shippingRates: [flat], tax: noTax });
    expect(r.lineDiscounts).toEqual([0, 500]);
  });

  it("scoped to products", () => {
    const r = priceOrder({ lines, coupon: coupon({ type: "fixed", value: 300, productIds: ["p1"] }), now, shippingRates: [flat], tax: noTax });
    expect(r.lineDiscounts).toEqual([300, 0]);
  });

  it("rejects when nothing in the basket matches the scope", () => {
    expect(checkCoupon(coupon({ productIds: ["nope"] }), { lines, now })).toBe("not_applicable");
  });

  it("enforces minimum order, dates, active flag and limits", () => {
    expect(checkCoupon(null, { lines, now })).toBe("not_found");
    expect(checkCoupon(coupon({ active: false }), { lines, now })).toBe("inactive");
    expect(checkCoupon(coupon({ minSubtotal: 5000 }), { lines, now })).toBe("min_subtotal");
    expect(checkCoupon(coupon({ startsAt: new Date("2026-12-01") }), { lines, now })).toBe("not_started");
    expect(checkCoupon(coupon({ endsAt: new Date("2026-11-01") }), { lines, now })).toBe("expired");
    expect(checkCoupon(coupon({ usageLimit: 5, usedCount: 5 }), { lines, now })).toBe("usage_limit");
    expect(checkCoupon(coupon({ usageLimit: 5, usedCount: 4 }), { lines, now })).toBeNull();
  });

  it("per-customer limits need a signed-in customer", () => {
    expect(checkCoupon(coupon({ perCustomerLimit: 1 }), { lines, now, customerUses: null })).toBe("login_required");
    expect(checkCoupon(coupon({ perCustomerLimit: 1 }), { lines, now, customerUses: 1 })).toBe("customer_limit");
    expect(checkCoupon(coupon({ perCustomerLimit: 2 }), { lines, now, customerUses: 1 })).toBeNull();
  });

  it("an invalid coupon leaves the price untouched and says why", () => {
    const r = priceOrder({ lines, coupon: coupon({ minSubtotal: 99999 }), now, shippingRates: [flat], tax: noTax });
    expect(r.discount).toBe(0);
    expect(r.couponError).toBe("min_subtotal");
    expect(r.coupon).toBeNull();
  });

  it("allocate splits exactly, with remainders to the biggest fractions", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(10, [0, 5])).toEqual([0, 10]);
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
    const parts = allocate(997, [333, 333, 334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(997);
  });
});

describe("price queries", () => {
  it("reads under/over/ranges and keeps the words", () => {
    expect(parsePriceQuery("headphones under 50")).toEqual({ text: "headphones", min: undefined, max: 50 });
    expect(parsePriceQuery("bags over £30")).toEqual({ text: "bags", min: 30, max: undefined });
    expect(parsePriceQuery("lamp 10-20")).toEqual({ text: "lamp", min: 10, max: 20 });
    expect(parsePriceQuery("mug 20 to 10")).toEqual({ text: "mug", min: 10, max: 20 });
    expect(parsePriceQuery("below $15.50")).toEqual({ text: "", min: undefined, max: 15.5 });
  });
});
