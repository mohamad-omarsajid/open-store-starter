/**
 * Pricing engine: pure functions, no database, no framework.
 * Everything money-related in a quote or an order goes through `priceOrder`,
 * so the cart page, the checkout and the placed order can never disagree.
 * All amounts are integers in base-currency minor units.
 */

export type PricedLine = {
  variantId: string;
  productId: string;
  categoryId: string | null;
  unitPrice: number;
  qty: number;
  weightGrams: number;
};

export type CouponInput = {
  id: string;
  code: string;
  type: "percent" | "fixed" | "free_shipping";
  value: number;
  minSubtotal: number;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  productIds: string[];
  categoryIds: string[];
  active: boolean;
};

export type CouponRejection =
  "not_found" | "inactive" | "not_started" | "expired" | "usage_limit" | "customer_limit" | "min_subtotal" | "not_applicable" | "login_required";

export type ShippingRateInput = {
  id: string;
  name: string;
  type: "flat" | "weight";
  price: number;
  perKg: number;
  freeOver: number | null;
  minWeightGrams: number | null;
  maxWeightGrams: number | null;
  etaDays: string | null;
};

export type TaxInput = {
  enabled: boolean;
  pricesIncludeTax: boolean;
  taxShipping: boolean;
  /** basis points, 2000 = 20% */
  rateBps: number;
};

export type PriceOrderInput = {
  lines: PricedLine[];
  coupon?: CouponInput | null;
  /** Times this customer already used the coupon (null when signed out). */
  customerCouponUses?: number | null;
  now?: Date;
  shippingRates: ShippingRateInput[];
  shippingRateId?: string | null;
  tax: TaxInput;
};

export type ShippingOption = { id: string; name: string; price: number; etaDays: string | null; free: boolean };

export type PriceOrderResult = {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  weightGrams: number;
  /** Discount per line, same order as input lines. */
  lineDiscounts: number[];
  coupon: { code: string; id: string; type: CouponInput["type"]; freeShipping: boolean } | null;
  couponError: CouponRejection | null;
  shippingOptions: ShippingOption[];
  shippingRateId: string | null;
  /** True when there are lines but no rate can ship to the address. */
  noShipping: boolean;
};

export function lineSubtotal(lines: PricedLine[]) {
  return lines.reduce((n, l) => n + l.unitPrice * l.qty, 0);
}

function eligibleIndexes(coupon: CouponInput, lines: PricedLine[]) {
  const scoped = coupon.productIds.length > 0 || coupon.categoryIds.length > 0;
  return lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => !scoped || coupon.productIds.includes(l.productId) || (l.categoryId !== null && coupon.categoryIds.includes(l.categoryId)))
    .map(({ i }) => i);
}

/** Server-side coupon rules. Returns null when the coupon can be applied. */
export function checkCoupon(
  coupon: CouponInput | null | undefined,
  ctx: { lines: PricedLine[]; customerUses?: number | null; now: Date },
): CouponRejection | null {
  if (!coupon) return "not_found";
  if (!coupon.active) return "inactive";
  if (coupon.startsAt && ctx.now < coupon.startsAt) return "not_started";
  if (coupon.endsAt && ctx.now > coupon.endsAt) return "expired";
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return "usage_limit";
  if (coupon.perCustomerLimit !== null) {
    if (ctx.customerUses === null || ctx.customerUses === undefined) return "login_required";
    if (ctx.customerUses >= coupon.perCustomerLimit) return "customer_limit";
  }
  if (lineSubtotal(ctx.lines) < coupon.minSubtotal) return "min_subtotal";
  if (eligibleIndexes(coupon, ctx.lines).length === 0) return "not_applicable";
  return null;
}

/** Splits `amount` across `weights` proportionally; rounding remainder goes to the largest weights. */
export function allocate(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || amount <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / total);
  const out = raw.map(Math.floor);
  let rest = amount - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ frac: r - Math.floor(r), i })).sort((a, b) => b.frac - a.frac || weights[b.i] - weights[a.i]);
  for (let k = 0; rest > 0 && k < order.length; k++, rest--) out[order[k].i] += 1;
  return out;
}

export function couponDiscount(coupon: CouponInput, lines: PricedLine[]): number[] {
  const idx = eligibleIndexes(coupon, lines);
  const weights = lines.map((l, i) => (idx.includes(i) ? l.unitPrice * l.qty : 0));
  const eligible = weights.reduce((a, b) => a + b, 0);
  let amount = 0;
  if (coupon.type === "percent") amount = Math.round((eligible * Math.min(100, Math.max(0, coupon.value))) / 100);
  else if (coupon.type === "fixed") amount = Math.min(Math.max(0, coupon.value), eligible);
  return allocate(amount, weights);
}

export function shippingPrice(rate: ShippingRateInput, weightGrams: number, goodsAfterDiscount: number): number | null {
  if (rate.minWeightGrams !== null && weightGrams < rate.minWeightGrams) return null;
  if (rate.maxWeightGrams !== null && weightGrams > rate.maxWeightGrams) return null;
  if (rate.freeOver !== null && goodsAfterDiscount >= rate.freeOver) return 0;
  if (rate.type === "weight") return rate.price + rate.perKg * Math.ceil(Math.max(0, weightGrams) / 1000);
  return rate.price;
}

/** Tax contained in a tax-inclusive amount, or added on top of a tax-exclusive one. */
export function taxOn(amount: number, rateBps: number, inclusive: boolean) {
  if (rateBps <= 0 || amount <= 0) return 0;
  return inclusive ? Math.round((amount * rateBps) / (10_000 + rateBps)) : Math.round((amount * rateBps) / 10_000);
}

export function priceOrder(input: PriceOrderInput): PriceOrderResult {
  const now = input.now ?? new Date();
  const lines = input.lines.filter((l) => l.qty > 0);
  const subtotal = lineSubtotal(lines);
  const weightGrams = lines.reduce((n, l) => n + l.weightGrams * l.qty, 0);

  let couponError: CouponRejection | null = null;
  let lineDiscounts = lines.map(() => 0);
  let coupon: PriceOrderResult["coupon"] = null;
  if (input.coupon !== undefined) {
    couponError = checkCoupon(input.coupon, { lines, customerUses: input.customerCouponUses, now });
    if (!couponError && input.coupon) {
      lineDiscounts = couponDiscount(input.coupon, lines);
      coupon = {
        code: input.coupon.code,
        id: input.coupon.id,
        type: input.coupon.type,
        freeShipping: input.coupon.type === "free_shipping",
      };
    }
  }
  const discount = lineDiscounts.reduce((a, b) => a + b, 0);
  const goods = subtotal - discount;

  const shippingOptions: ShippingOption[] = [];
  for (const rate of input.shippingRates) {
    const price = shippingPrice(rate, weightGrams, goods);
    if (price === null) continue;
    const final = coupon?.freeShipping ? 0 : price;
    shippingOptions.push({ id: rate.id, name: rate.name, price: final, etaDays: rate.etaDays, free: final === 0 });
  }
  const chosen = shippingOptions.find((o) => o.id === input.shippingRateId) ?? shippingOptions.slice().sort((a, b) => a.price - b.price)[0] ?? null;
  const shipping = lines.length === 0 ? 0 : (chosen?.price ?? 0);

  let tax = 0;
  if (input.tax.enabled) {
    const taxable = goods + (input.tax.taxShipping ? shipping : 0);
    tax = taxOn(taxable, input.tax.rateBps, input.tax.pricesIncludeTax);
  }
  const total = goods + shipping + (input.tax.enabled && !input.tax.pricesIncludeTax ? tax : 0);

  return {
    subtotal,
    discount,
    shipping,
    tax,
    total,
    weightGrams,
    lineDiscounts,
    coupon,
    couponError,
    shippingOptions,
    shippingRateId: lines.length ? (chosen?.id ?? null) : null,
    noShipping: lines.length > 0 && shippingOptions.length === 0,
  };
}

/** Converts a base-currency amount with a manual rate (all supported currencies use 2 decimals). */
export function convert(amount: number, rate: number) {
  return Math.round(amount * rate);
}
