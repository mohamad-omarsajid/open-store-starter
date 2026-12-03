import { eq } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import jazzcash, { buildJazzcashForm, JAZZCASH_PENDING_CODES, verifyJazzcashHash } from "../../../plugins/payments/jazzcash";
import { applyPaymentEvent, type PaymentEventResult } from "../orders/service";
import { paymentContext, resolveSettings } from "./config";
import { paymentOrder } from "../checkout/service";

/**
 * Server side of the JazzCash page redirection flow. The routes in
 * src/app/api/payments/jazzcash/ are thin wrappers around these two functions.
 */

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type StartResult = { ok: true; html: string } | { ok: false; status: number; message: string; orderNumber?: string };

/**
 * The page that posts the signed form to JazzCash. Only for the signed-in owner of an
 * unpaid, not-cancelled JazzCash order: the amount comes from the database.
 */
export async function jazzcashStartPage(db: DB, number: string, userId: string, now = new Date()): Promise<StartResult> {
  const { enabled } = await resolveSettings(db, jazzcash);
  if (!enabled) return { ok: false, status: 404, message: "JazzCash is not available" };
  const order = await db.query.orders.findFirst({ where: eq(s.orders.number, number) });
  if (!order || order.userId !== userId || order.paymentProvider !== "jazzcash") return { ok: false, status: 404, message: "Order not found" };
  if (order.paymentStatus === "paid" || order.status === "cancelled" || !order.paymentRef) {
    return { ok: false, status: 409, message: "This order can no longer be paid", orderNumber: order.number };
  }
  const ctx = await paymentContext(db, jazzcash);
  const po = paymentOrder(order, ctx.storeName);
  const { action, fields } = buildJazzcashForm({ ...po, txnRef: order.paymentRef }, ctx, now);
  const inputs = Object.entries(fields)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join("\n");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Continue to JazzCash</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;padding:1rem;text-align:center;color:#111}button{font:inherit;font-weight:600;padding:.8rem 1.6rem;border:0;border-radius:999px;background:#111;color:#fff;cursor:pointer}</style>
</head><body>
<form id="jc" method="post" action="${esc(action)}">
<p>Taking you to JazzCash to pay order ${esc(order.number)}&hellip;</p>
${inputs}
<button type="submit">Continue to JazzCash</button>
</form>
<script>document.getElementById("jc").submit();</script>
</body></html>`;
  return { ok: true, html };
}

export type ReturnResult =
  | { ok: false; reason: "bad_signature" | "disabled" }
  | { ok: true; orderNumber: string | null; outcome: PaymentEventResult["outcome"] | "pending" | "unknown_order"; orderId?: string };

/**
 * JazzCash's POST back to pp_ReturnURL. Verifies pp_SecureHash first (rejects otherwise),
 * then applies the result once per pp_TxnRefNo: "000" = paid (amount and currency must match
 * the order), pending codes leave the order as it is, anything else = failed.
 */
export async function handleJazzcashReturn(db: DB, fields: Record<string, string>): Promise<ReturnResult> {
  const { enabled, settings } = await resolveSettings(db, jazzcash);
  if (!enabled) return { ok: false, reason: "disabled" };
  if (!verifyJazzcashHash(fields, String(settings.integritySalt ?? ""))) return { ok: false, reason: "bad_signature" };

  const number = (fields.pp_BillReference ?? "").trim();
  const txnRef = (fields.pp_TxnRefNo ?? "").trim();
  const code = (fields.pp_ResponseCode ?? "").trim();
  const order = /^[A-Za-z0-9-]{1,40}$/.test(number) ? await db.query.orders.findFirst({ where: eq(s.orders.number, number) }) : undefined;
  if (!order || order.paymentProvider !== "jazzcash" || !txnRef || order.paymentRef !== txnRef) {
    return { ok: true, orderNumber: order?.number ?? null, outcome: "unknown_order" };
  }
  if (JAZZCASH_PENDING_CODES.has(code)) return { ok: true, orderNumber: order.number, outcome: "pending", orderId: order.id };

  const amount = /^\d{1,12}$/.test(fields.pp_Amount ?? "") ? Number(fields.pp_Amount) : undefined;
  const result = await applyPaymentEvent(
    db,
    "jazzcash",
    code === "000"
      ? {
          type: "payment_succeeded",
          eventId: txnRef,
          orderId: order.id,
          paymentRef: txnRef,
          amount,
          currency: (fields.pp_TxnCurrency || "PKR").toUpperCase(),
        }
      : { type: "payment_failed", eventId: txnRef, orderId: order.id, paymentRef: txnRef },
  );
  return { ok: true, orderNumber: order.number, outcome: result.outcome, orderId: "orderId" in result ? result.orderId : order.id };
}
