import { definePaymentPlugin, type PaymentContext, type WebhookEvent } from "@/server/payments/types";
import { checkoutCancelUrl, providerReturnUrl } from "@/server/payments/urls";

/** Currencies PayPal can charge (PKR is not one; checkout falls back to the base currency or USD). */
const PAYPAL_CURRENCIES = [
  "AUD",
  "BRL",
  "CAD",
  "CNY",
  "CZK",
  "DKK",
  "EUR",
  "HKD",
  "HUF",
  "ILS",
  "JPY",
  "MYR",
  "MXN",
  "TWD",
  "NZD",
  "NOK",
  "PHP",
  "PLN",
  "GBP",
  "SGD",
  "SEK",
  "CHF",
  "THB",
  "USD",
];

function base(ctx: PaymentContext) {
  return ctx.settings.mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

async function token(ctx: PaymentContext): Promise<string> {
  const id = String(ctx.settings.clientId ?? "");
  const secret = String(ctx.settings.clientSecret ?? "");
  if (!id || !secret) throw new Error("PayPal client id/secret are not set");
  const res = await fetch(`${base(ctx)}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`PayPal auth failed (${res.status})`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function api<T>(ctx: PaymentContext, path: string, body: unknown, requestId?: string): Promise<T> {
  const res = await fetch(`${base(ctx)}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await token(ctx)}`,
      "Content-Type": "application/json",
      ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T;
  if (!res.ok) throw new Error(`PayPal ${path} failed (${res.status})`);
  return json;
}

const toValue = (minor: number) => (minor / 100).toFixed(2);
const toMinor = (value: string | undefined) => (value ? Math.round(Number(value) * 100) : undefined);

type PayPalResource = {
  id: string;
  status?: string;
  custom_id?: string;
  amount?: { value: string; currency_code: string };
};

export default definePaymentPlugin({
  id: "paypal",
  name: "PayPal",
  description: "PayPal wallet and cards through PayPal Checkout.",
  kind: "online",
  currencies: PAYPAL_CURRENCIES,
  setupHelp: {
    label: "PayPal developer dashboard: Apps & Credentials",
    url: "https://developer.paypal.com/dashboard/applications",
    steps:
      "Sign in to the PayPal developer dashboard, open Apps & Credentials, pick Sandbox or Live and create an app. Copy its Client ID and Secret. In the app's Webhooks section add <your site>/api/webhooks/paypal (events: Payment capture completed, denied, refunded) and copy the Webhook ID. Mode must match the credentials.",
  },
  settingsSchema: [
    { key: "mode", label: "Mode", type: "select", options: ["sandbox", "live"], required: true, env: "PAYPAL_MODE" },
    { key: "clientId", label: "Client ID", type: "text", required: true, env: "PAYPAL_CLIENT_ID" },
    { key: "clientSecret", label: "Client secret", type: "secret", required: true, env: "PAYPAL_CLIENT_SECRET" },
    {
      key: "webhookId",
      label: "Webhook ID",
      type: "text",
      required: true,
      env: "PAYPAL_WEBHOOK_ID",
      help: "Create a webhook for /api/webhooks/paypal and paste its ID",
    },
  ],

  async createPayment(order, ctx) {
    const created = await api<{ id: string; links: { rel: string; href: string }[] }>(
      ctx,
      "/v2/checkout/orders",
      {
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: order.id,
            custom_id: order.id,
            invoice_id: order.number,
            description: order.description.slice(0, 127),
            amount: { currency_code: order.currency, value: toValue(order.amount) },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              brand_name: ctx.storeName.slice(0, 127),
              user_action: "PAY_NOW",
              shipping_preference: "NO_SHIPPING",
              return_url: providerReturnUrl(ctx.appUrl, "paypal", order.number),
              cancel_url: checkoutCancelUrl(ctx.appUrl, order.number),
            },
          },
        },
      },
      `create-${order.id}`,
    );
    const link = created.links.find((l) => l.rel === "payer-action" || l.rel === "approve");
    if (!link) throw new Error("PayPal did not return an approval link");
    return { type: "redirect", url: link.href, ref: created.id };
  },

  /** Buyer approved on PayPal: capture. The capture webhook (not this) marks the order paid. */
  async handleReturn(query, order, ctx) {
    const paypalOrderId = query.get("token");
    if (!paypalOrderId || paypalOrderId !== order.paymentRef) return;
    try {
      await api(ctx, `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {}, `capture-${order.id}`);
    } catch {
      // Already captured or declined: the webhook carries the final result.
    }
  },

  async verifyWebhook({ rawBody, headers }, ctx) {
    const webhookId = String(ctx.settings.webhookId ?? "");
    if (!webhookId) throw new Error("PayPal webhook id is not set");
    const h = (k: string) => headers.get(k) ?? "";
    if (!h("paypal-transmission-sig")) throw new Error("Missing PayPal signature");
    const event = JSON.parse(rawBody) as { id: string; event_type: string; resource: PayPalResource };
    // PayPal checks the signature against the exact event we received.
    const check = await api<{ verification_status: string }>(ctx, "/v1/notifications/verify-webhook-signature", {
      auth_algo: h("paypal-auth-algo"),
      cert_url: h("paypal-cert-url"),
      transmission_id: h("paypal-transmission-id"),
      transmission_sig: h("paypal-transmission-sig"),
      transmission_time: h("paypal-transmission-time"),
      webhook_id: webhookId,
      webhook_event: event,
    });
    if (check.verification_status !== "SUCCESS") throw new Error("PayPal signature check failed");

    const r = event.resource;
    const out: WebhookEvent[] = [];
    switch (event.event_type) {
      case "PAYMENT.CAPTURE.COMPLETED":
        out.push({
          type: "payment_succeeded",
          eventId: event.id,
          orderId: r.custom_id ?? null,
          paymentRef: r.id,
          amount: toMinor(r.amount?.value),
          currency: r.amount?.currency_code,
        });
        break;
      case "PAYMENT.CAPTURE.DENIED":
      case "PAYMENT.CAPTURE.DECLINED":
        out.push({ type: "payment_failed", eventId: event.id, orderId: r.custom_id ?? null, paymentRef: r.id });
        break;
      case "PAYMENT.REFUND.COMPLETED":
        out.push({
          type: "refund_succeeded",
          eventId: event.id,
          orderId: r.custom_id ?? null,
          refundRef: r.id,
          amount: toMinor(r.amount?.value),
          currency: r.amount?.currency_code,
        });
        break;
      default:
        out.push({ type: "ignored", eventId: event.id });
    }
    return out;
  },

  async refund({ order, amount, reason, idempotencyKey }, ctx) {
    if (!order.paymentRef) throw new Error("No PayPal capture to refund");
    const res = await api<{ id: string; status: string }>(
      ctx,
      `/v2/payments/captures/${encodeURIComponent(order.paymentRef)}/refund`,
      {
        amount: { value: toValue(amount), currency_code: order.currency },
        custom_id: order.id,
        note_to_payer: (reason ?? "Refund").slice(0, 255),
      },
      idempotencyKey,
    );
    const status = res.status === "COMPLETED" ? "succeeded" : res.status === "FAILED" || res.status === "CANCELLED" ? "failed" : "pending";
    return { ref: res.id, status };
  },
});
