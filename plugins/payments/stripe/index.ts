import Stripe from "stripe";
import { definePaymentPlugin, type PaymentContext, type WebhookEvent } from "@/server/payments/types";
import { orderReturnUrl, checkoutCancelUrl } from "@/server/payments/urls";

function client(ctx: PaymentContext) {
  const key = String(ctx.settings.secretKey ?? "");
  if (!key) throw new Error("Stripe secret key is not set");
  return new Stripe(key);
}

const upper = (c: string | null | undefined) => (c ?? "").toUpperCase();
const piId = (pi: string | Stripe.PaymentIntent | null) => (typeof pi === "string" ? pi : (pi?.id ?? null));

export default definePaymentPlugin({
  id: "stripe",
  name: "Stripe",
  description: "Cards, Apple Pay and Google Pay through Stripe Checkout. Card data never touches this server.",
  kind: "online",
  // Stripe charges in 135+ currencies, including GBP, USD and PKR.
  currencies: "any",
  setupHelp: {
    label: "Stripe dashboard: API keys",
    url: "https://dashboard.stripe.com/apikeys",
    steps:
      "In the Stripe dashboard open Developers > API keys and copy the publishable key (pk_...) and secret key (sk_...). Then open Developers > Webhooks, add an endpoint for <your site>/api/webhooks/stripe and copy its signing secret (whsec_...). Use test-mode keys until you are ready to take real payments.",
  },
  settingsSchema: [
    { key: "secretKey", label: "Secret key", type: "secret", required: true, env: "STRIPE_SECRET_KEY", help: "Starts with sk_live_ or sk_test_" },
    {
      key: "webhookSecret",
      label: "Webhook signing secret",
      type: "secret",
      required: true,
      env: "STRIPE_WEBHOOK_SECRET",
      help: "From the webhook endpoint pointing at /api/webhooks/stripe (starts with whsec_)",
    },
  ],

  async createPayment(order, ctx) {
    const stripe = client(ctx);
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: order.email,
        client_reference_id: order.id,
        metadata: { orderId: order.id, orderNumber: order.number },
        payment_intent_data: { metadata: { orderId: order.id, orderNumber: order.number } },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: order.currency.toLowerCase(),
              unit_amount: order.amount,
              product_data: { name: `${ctx.storeName} order ${order.number}` },
            },
          },
        ],
        success_url: orderReturnUrl(ctx.appUrl, order.number),
        cancel_url: checkoutCancelUrl(ctx.appUrl, order.number),
        // No expires_at: params must be identical for the idempotent retry to return the same session.
      },
      { idempotencyKey: `checkout-${order.id}` },
    );
    if (!session.url) throw new Error("Stripe did not return a checkout URL");
    return { type: "redirect", url: session.url, ref: session.id };
  },

  async verifyWebhook({ rawBody, headers }, ctx) {
    const secret = String(ctx.settings.webhookSecret ?? "");
    const signature = headers.get("stripe-signature");
    if (!secret || !signature) throw new Error("Missing Stripe signature or webhook secret");
    // Throws when the signature does not match the raw body.
    const event = client(ctx).webhooks.constructEvent(rawBody, signature, secret);
    const out: WebhookEvent[] = [];
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object;
        if (s.payment_status === "paid") {
          out.push({
            type: "payment_succeeded",
            eventId: event.id,
            orderId: s.metadata?.orderId ?? s.client_reference_id ?? null,
            paymentRef: piId(s.payment_intent),
            amount: s.amount_total ?? undefined,
            currency: upper(s.currency),
          });
        } else out.push({ type: "ignored", eventId: event.id });
        break;
      }
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        const s = event.data.object;
        out.push({ type: "payment_failed", eventId: event.id, orderId: s.metadata?.orderId ?? s.client_reference_id ?? null });
        break;
      }
      case "refund.created":
      case "refund.updated": {
        const r = event.data.object;
        if (r.status === "succeeded" || r.status === "failed" || r.status === "canceled") {
          out.push({
            type: r.status === "succeeded" ? "refund_succeeded" : "refund_failed",
            eventId: event.id,
            orderId: r.metadata?.orderId ?? null,
            refundRef: r.id,
            amount: r.amount,
            currency: upper(r.currency),
          });
        } else out.push({ type: "ignored", eventId: event.id });
        break;
      }
      default:
        out.push({ type: "ignored", eventId: event.id });
    }
    return out;
  },

  async refund({ order, amount, reason, idempotencyKey }, ctx) {
    if (!order.paymentRef || !order.paymentRef.startsWith("pi_")) throw new Error("No Stripe payment to refund");
    const refund = await client(ctx).refunds.create(
      {
        payment_intent: order.paymentRef,
        amount,
        reason: "requested_by_customer",
        metadata: { orderId: order.id, note: (reason ?? "").slice(0, 200) },
      },
      { idempotencyKey },
    );
    const status = refund.status === "succeeded" ? "succeeded" : refund.status === "failed" || refund.status === "canceled" ? "failed" : "pending";
    return { ref: refund.id, status };
  },
});
