import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { definePaymentPlugin, type PaymentContext, type PaymentOrder } from "@/server/payments/types";

/**
 * JazzCash Hosted Checkout ("Page Redirection", v1.1), Pakistan, PKR only.
 *
 * JazzCash has no server-to-server "create session" call: the buyer's browser must POST a
 * signed form to JazzCash. So createPayment returns a redirect to our own
 * /api/payments/jazzcash/start route, which looks the order up server-side (amount from the
 * database, never from the URL) and serves a page that auto-submits the form.
 * JazzCash POSTs the result back to /api/payments/jazzcash/return, which verifies
 * pp_SecureHash and applies the payment through the same core as the webhooks.
 */

export const JAZZCASH_URLS = {
  sandbox: "https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/",
  live: "https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/",
} as const;

export type JazzcashMode = keyof typeof JAZZCASH_URLS;

export function jazzcashMode(settings: PaymentContext["settings"]): JazzcashMode {
  return settings.mode === "live" ? "live" : "sandbox";
}

/**
 * pp_SecureHash: HMAC-SHA256 keyed with the Integrity Salt over
 * salt & value & value ... (non-empty pp_* fields except pp_SecureHash, sorted by field name).
 * Hex, upper case.
 */
export function jazzcashHash(fields: Record<string, string>, integritySalt: string): string {
  const values = Object.keys(fields)
    .filter((k) => k.startsWith("pp_") && k !== "pp_SecureHash" && fields[k] !== "")
    .sort()
    .map((k) => fields[k]);
  const message = [integritySalt, ...values].join("&");
  return createHmac("sha256", integritySalt).update(message, "utf8").digest("hex").toUpperCase();
}

/** Constant-time check of the pp_SecureHash JazzCash sent back. */
export function verifyJazzcashHash(fields: Record<string, string>, integritySalt: string): boolean {
  const got = (fields.pp_SecureHash ?? "").toUpperCase();
  if (!integritySalt || !/^[0-9A-F]{64}$/.test(got)) return false;
  const want = jazzcashHash(fields, integritySalt);
  const a = Buffer.from(got, "utf8");
  const b = Buffer.from(want, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** yyyyMMddHHmmss in Pakistan time (UTC+5, no daylight saving). */
export function karachiTimestamp(d: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Karachi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}${parts.month}${parts.day}${parts.hour}${parts.minute}${parts.second}`;
}

/**
 * pp_TxnRefNo: "T" + order number (letters/digits) + 8 hex of the order id, at most 20 characters.
 * Deterministic per order, so a retried checkout points at the same JazzCash transaction.
 */
export function jazzcashTxnRef(order: Pick<PaymentOrder, "id" | "number">): string {
  const suffix = createHash("sha256").update(order.id).digest("hex").slice(0, 8).toUpperCase();
  const num = order.number.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(-11);
  return `T${num}${suffix}`.slice(0, 20);
}

/** JazzCash only accepts plain text in pp_Description. */
const plain = (s: string, max: number) =>
  s
    .replace(/[^A-Za-z0-9 .,_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** The signed form the buyer's browser posts to JazzCash. `order.amount` is PKR paisa from the database. */
export function buildJazzcashForm(
  order: Pick<PaymentOrder, "number" | "amount" | "currency" | "description"> & { txnRef: string },
  ctx: Pick<PaymentContext, "settings" | "appUrl">,
  now = new Date(),
): { action: string; fields: Record<string, string> } {
  if (order.currency.toUpperCase() !== "PKR") throw new Error("JazzCash only charges PKR");
  if (!Number.isInteger(order.amount) || order.amount <= 0) throw new Error("Invalid amount");
  const merchantId = String(ctx.settings.merchantId ?? "");
  const password = String(ctx.settings.password ?? "");
  const salt = String(ctx.settings.integritySalt ?? "");
  if (!merchantId || !password || !salt) throw new Error("JazzCash merchant ID, password and integrity salt are not set");
  const fields: Record<string, string> = {
    pp_Version: "1.1",
    pp_TxnType: "",
    pp_Language: "EN",
    pp_MerchantID: merchantId,
    pp_SubMerchantID: "",
    pp_Password: password,
    pp_BankID: "",
    pp_ProductID: "",
    pp_TxnRefNo: order.txnRef,
    pp_Amount: String(order.amount),
    pp_TxnCurrency: "PKR",
    pp_TxnDateTime: karachiTimestamp(now),
    pp_BillReference: order.number,
    pp_Description: plain(order.description, 100) || "Order",
    pp_TxnExpiryDateTime: karachiTimestamp(new Date(now.getTime() + 24 * 3600_000)),
    pp_ReturnURL: `${ctx.appUrl}/api/payments/jazzcash/return`,
    ppmpf_1: "",
    ppmpf_2: "",
    ppmpf_3: "",
    ppmpf_4: "",
    ppmpf_5: "",
  };
  fields.pp_SecureHash = jazzcashHash(fields, salt);
  return { action: JAZZCASH_URLS[jazzcashMode(ctx.settings)], fields };
}

/** Response codes that mean "not finished yet" (voucher / over-the-counter, wallet pending): leave the order pending. */
export const JAZZCASH_PENDING_CODES = new Set(["124", "157"]);

export default definePaymentPlugin({
  id: "jazzcash",
  name: "JazzCash",
  description: "JazzCash mobile wallet and cards (Pakistan, PKR).",
  kind: "online",
  currencies: ["PKR"],
  setupHelp: {
    label: "JazzCash merchant portal",
    url: "https://sandbox.jazzcash.com.pk/Sandbox",
    steps:
      "Sign up for a sandbox account on the JazzCash sandbox portal (or ask JazzCash for a live merchant account). Under Merchant Integration copy the Merchant ID, Password and Integrity Salt. Set the return URL to <your site>/api/payments/jazzcash/return. Switch Mode to live only with live credentials.",
  },
  settingsSchema: [
    { key: "mode", label: "Mode", type: "select", options: ["sandbox", "live"], env: "JAZZCASH_MODE", help: "Empty = sandbox" },
    { key: "merchantId", label: "Merchant ID", type: "text", required: true, env: "JAZZCASH_MERCHANT_ID", help: "e.g. MC12345" },
    { key: "password", label: "Password", type: "secret", required: true, env: "JAZZCASH_PASSWORD" },
    { key: "integritySalt", label: "Integrity salt", type: "secret", required: true, env: "JAZZCASH_INTEGRITY_SALT" },
  ],

  async createPayment(order, ctx) {
    if (order.currency.toUpperCase() !== "PKR") throw new Error("JazzCash only charges PKR");
    const ref = jazzcashTxnRef(order);
    // Our start page builds and signs the form from the order in the database.
    return { type: "redirect", url: `${ctx.appUrl}/api/payments/jazzcash/start?order=${encodeURIComponent(order.number)}`, ref };
  },
});
