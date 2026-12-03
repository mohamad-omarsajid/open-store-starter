/**
 * Payment plugin contract. Stripe, PayPal and cash on delivery implement it,
 * and so can any community gateway (see plugins/payments/README.md).
 * Plugins never decide what an order costs: they receive the server-calculated
 * amount and report back what the gateway says.
 */

export type SettingField = {
  key: string;
  label: string;
  type: "text" | "secret" | "number" | "boolean" | "select" | "countries";
  required?: boolean;
  options?: string[];
  help?: string;
  /** Environment variable that supplies this value when it is not saved in /admin. */
  env?: string;
};

export type PaymentSettings = Record<string, unknown>;

export type PaymentContext = {
  settings: PaymentSettings;
  /** Public base URL of the store, e.g. https://shop.example.com */
  appUrl: string;
  storeName: string;
};

/** The order as a plugin sees it. Amounts are in the charge currency's minor units. */
export type PaymentOrder = {
  id: string;
  number: string;
  email: string;
  currency: string;
  amount: number;
  description: string;
  country: string;
  paymentRef: string | null;
};

export type CreatePaymentResult =
  { type: "redirect"; url: string; ref: string } | { type: "client_secret"; clientSecret: string; ref: string } | { type: "none"; ref?: string };

export type WebhookEvent =
  | {
      type: "payment_succeeded" | "payment_failed";
      eventId: string;
      orderId: string | null;
      paymentRef?: string | null;
      amount?: number;
      currency?: string;
    }
  | {
      type: "refund_succeeded" | "refund_failed";
      eventId: string;
      orderId: string | null;
      refundRef: string;
      amount?: number;
      currency?: string;
    }
  | { type: "ignored"; eventId: string };

export type AvailabilityInput = { country: string; totalBase: number; currency: string; baseCurrency: string };

export interface PaymentPlugin {
  id: string;
  name: string;
  description: string;
  /** "online" orders wait for a webhook; "offline" (COD) orders are paid by the admin on delivery. */
  kind: "online" | "offline";
  /** ISO currency codes the gateway can charge, or "any". */
  currencies: string[] | "any";
  settingsSchema: SettingField[];
  /** Shown on /admin/payments: where the owner gets the keys. */
  setupHelp?: { label: string; url: string; steps: string };
  /** Extra rules (e.g. COD countries and max order). Return a reason string to hide the method. */
  isAvailable?(input: AvailabilityInput, settings: PaymentSettings): true | string;
  createPayment(order: PaymentOrder, ctx: PaymentContext): Promise<CreatePaymentResult>;
  /**
   * Verifies the gateway's signature on the raw body and returns normalised events.
   * Must throw if the signature is missing or wrong.
   */
  verifyWebhook?(req: { rawBody: string; headers: Headers }, ctx: PaymentContext): Promise<WebhookEvent[]>;
  /** Called when the buyer comes back from the gateway (e.g. PayPal capture). Never marks the order paid. */
  handleReturn?(query: URLSearchParams, order: PaymentOrder, ctx: PaymentContext): Promise<void>;
  /** Full or partial refund. `amount` is in the charge currency's minor units. */
  refund?(
    input: { order: PaymentOrder; amount: number; reason?: string; idempotencyKey: string },
    ctx: PaymentContext,
  ): Promise<{ ref: string; status: "pending" | "succeeded" | "failed" }>;
}

export function definePaymentPlugin(p: PaymentPlugin): PaymentPlugin {
  return p;
}
