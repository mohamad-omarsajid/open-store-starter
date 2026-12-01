/**
 * Template for a new payment gateway (e.g. JazzCash, Easypaisa).
 * Copy this folder to plugins/payments/<your-id>/, fill in the TODOs,
 * then add one line to src/server/payments/plugins.ts. See README.md here.
 */
import { definePaymentPlugin } from "@/server/payments/types";
import { orderReturnUrl } from "@/server/payments/urls";

export default definePaymentPlugin({
  id: "template",
  name: "Template gateway",
  description: "Replace with one sentence about the gateway.",
  kind: "online",
  currencies: ["PKR"],
  settingsSchema: [
    { key: "merchantId", label: "Merchant ID", type: "text", required: true, env: "TEMPLATE_MERCHANT_ID" },
    { key: "secret", label: "Integrity salt / secret", type: "secret", required: true, env: "TEMPLATE_SECRET" },
  ],

  async createPayment(order, ctx) {
    // TODO: call the gateway with order.amount (minor units) and order.currency.
    // Never compute the amount here: it is already the server-calculated total.
    void ctx.settings.merchantId;
    return { type: "redirect", url: orderReturnUrl(ctx.appUrl, order.number), ref: `template-${order.id}` };
  },

  async verifyWebhook({ rawBody, headers }) {
    // TODO: check the gateway's signature (HMAC of rawBody with ctx.settings.secret) and THROW if it fails.
    void rawBody;
    void headers;
    throw new Error("Template plugin: verifyWebhook not implemented");
  },
});
