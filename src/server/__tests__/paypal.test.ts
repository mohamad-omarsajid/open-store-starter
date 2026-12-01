import { afterEach, describe, expect, it, vi } from "vitest";
import paypal from "../../../plugins/payments/paypal";

const ctx = { settings: { mode: "sandbox", clientId: "id", clientSecret: "secret", webhookId: "WH-1" }, appUrl: "http://x", storeName: "T" };
const event = {
  id: "WH-EVT-1",
  event_type: "PAYMENT.CAPTURE.COMPLETED",
  resource: { id: "CAP-1", custom_id: "order-1", amount: { value: "43.00", currency_code: "GBP" } },
};
const headers = new Headers({
  "paypal-transmission-sig": "sig",
  "paypal-transmission-id": "t1",
  "paypal-transmission-time": "2026-11-30T00:00:00Z",
  "paypal-cert-url": "https://api.paypal.com/cert",
  "paypal-auth-algo": "SHA256withRSA",
});

function mockPayPal(verification: string) {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, body: init.body && String(init.body).startsWith("{") ? JSON.parse(String(init.body)) : init.body });
    if (url.endsWith("/v1/oauth2/token")) return Response.json({ access_token: "tok" });
    if (url.endsWith("/v1/notifications/verify-webhook-signature")) return Response.json({ verification_status: verification });
    return new Response("{}", { status: 404 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("PayPal webhook verification", () => {
  it("asks PayPal to verify the exact event and maps a completed capture", async () => {
    const calls = mockPayPal("SUCCESS");
    const out = await paypal.verifyWebhook!({ rawBody: JSON.stringify(event), headers }, ctx);
    expect(out).toEqual([{ type: "payment_succeeded", eventId: "WH-EVT-1", orderId: "order-1", paymentRef: "CAP-1", amount: 4300, currency: "GBP" }]);
    const verify = calls.find((c) => c.url.endsWith("verify-webhook-signature"))!;
    expect(verify.url.startsWith("https://api-m.sandbox.paypal.com")).toBe(true);
    expect(verify.body).toMatchObject({ webhook_id: "WH-1", transmission_sig: "sig", webhook_event: event });
  });

  it("throws when PayPal says the signature is wrong or headers are missing", async () => {
    mockPayPal("FAILURE");
    await expect(paypal.verifyWebhook!({ rawBody: JSON.stringify(event), headers }, ctx)).rejects.toThrow(/signature/i);
    await expect(paypal.verifyWebhook!({ rawBody: JSON.stringify(event), headers: new Headers() }, ctx)).rejects.toThrow(/signature/i);
    await expect(
      paypal.verifyWebhook!({ rawBody: JSON.stringify(event), headers }, { ...ctx, settings: { ...ctx.settings, webhookId: "" } }),
    ).rejects.toThrow();
  });
});
