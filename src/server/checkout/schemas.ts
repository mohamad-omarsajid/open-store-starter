import { z } from "zod";

export const lineSchema = z.object({
  variantId: z.string().min(1).max(64),
  qty: z.number().int().min(1).max(999),
});

export const addressSchema = z.object({
  name: z.string().trim().min(1).max(120),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().min(1).max(120),
  region: z.string().trim().max(120).optional().nullable(),
  postcode: z.string().trim().max(20).default(""),
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, "Use a 2-letter country code")
    .transform((c) => c.toUpperCase()),
  phone: z.string().trim().max(40).optional().nullable(),
});

export const currencySchema = z
  .string()
  .regex(/^[A-Za-z]{3}$/)
  .transform((c) => c.toUpperCase());

/** POST /api/checkout/quote */
export const quoteSchema = z.object({
  /** Guest/device cart lines. Signed-in customers can omit this to use their saved cart. */
  lines: z.array(lineSchema).max(50).optional(),
  address: addressSchema.partial().extend({ country: addressSchema.shape.country }).optional(),
  addressId: z.string().max(64).optional(),
  shippingRateId: z.string().max(64).optional().nullable(),
  couponCode: z.string().trim().max(40).optional().nullable(),
  currency: currencySchema.optional(),
  paymentMethod: z.string().max(40).optional(),
});

/** POST /api/checkout */
export const placeOrderSchema = z.object({
  address: addressSchema.optional(),
  addressId: z.string().max(64).optional(),
  saveAddress: z.boolean().optional(),
  shippingRateId: z.string().min(1).max(64),
  couponCode: z.string().trim().max(40).optional().nullable(),
  currency: currencySchema.optional(),
  paymentMethod: z.string().min(1).max(40),
  /** Random id generated once per checkout attempt in the browser; a retry returns the same order. */
  idempotencyKey: z.string().min(16).max(80),
  /** Totals the customer saw; if the server total differs, the order is refused so they can review. */
  expectedTotal: z.number().int().nonnegative().optional(),
  customerNote: z.string().trim().max(500).optional().nullable(),
  turnstileToken: z.string().max(4096).optional(),
});

export type QuoteInput = z.infer<typeof quoteSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
