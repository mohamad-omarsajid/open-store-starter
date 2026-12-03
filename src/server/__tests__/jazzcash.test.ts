import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import jazzcash, { buildJazzcashForm, jazzcashHash, jazzcashTxnRef, karachiTimestamp, verifyJazzcashHash } from "../../../plugins/payments/jazzcash";
import { placeOrder } from "../checkout/service";
import { saveProviderSettings } from "../payments/config";
import { handleJazzcashReturn, jazzcashStartPage } from "../payments/jazzcash";
import { getPlugin } from "../payments/plugins";

process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";

const SALT = "testsalt0123";

/** Fixed request fields; empty ones (pp_TxnType, ppmpf_1) are left out of the hash. */
const vector: Record<string, string> = {
  pp_Version: "1.1",
  pp_TxnType: "",
  pp_Language: "EN",
  pp_MerchantID: "MC00000",
  pp_Password: "pass123",
  pp_TxnRefNo: "T1234567890",
  pp_Amount: "150000",
  pp_TxnCurrency: "PKR",
  pp_TxnDateTime: "20261204120000",
  pp_BillReference: "ORD-12345678",
  pp_Description: "Test",
  pp_TxnExpiryDateTime: "20261205120000",
  pp_ReturnURL: "https://shop.test/api/payments/jazzcash/return",
  ppmpf_1: "",
};
/** Computed by hand: HMAC-SHA256(salt, salt & values sorted by field name), upper-case hex. */
const VECTOR_HASH = "D918FA6AEA2B3D317C7B92994CC4C6410D42F2B7CDE8BB271E24CF337F2AD9A9";

describe("JazzCash secure hash", () => {
  it("matches a known vector built independently", () => {
    const message = [
      SALT,
      "150000", // pp_Amount
      "ORD-12345678", // pp_BillReference
      "Test", // pp_Description
      "EN", // pp_Language
      "MC00000", // pp_MerchantID
      "pass123", // pp_Password
      "https://shop.test/api/payments/jazzcash/return", // pp_ReturnURL
      "PKR", // pp_TxnCurrency
      "20261204120000", // pp_TxnDateTime
      "20261205120000", // pp_TxnExpiryDateTime
      "T1234567890", // pp_TxnRefNo
      "1.1", // pp_Version
    ].join("&");
    const raw = createHmac("sha256", SALT).update(message).digest("hex").toUpperCase();
    expect(raw).toBe(VECTOR_HASH);
    expect(jazzcashHash(vector, SALT)).toBe(VECTOR_HASH);
    // Field order in the object does not matter; pp_SecureHash itself is never hashed.
    const shuffled = Object.fromEntries(Object.entries(vector).reverse());
    expect(jazzcashHash({ ...shuffled, pp_SecureHash: "X" }, SALT)).toBe(VECTOR_HASH);
  });

  it("round-trips: a built form verifies, any change or wrong salt does not", () => {
    const { action, fields } = buildJazzcashForm(
      { number: "ORD-12345678", amount: 150000, currency: "PKR", description: "Kiosk order <ORD-12345678>", txnRef: "T1" },
      { settings: { merchantId: "MC1", password: "pw", integritySalt: SALT, mode: "sandbox" }, appUrl: "https://shop.test" },
      new Date("2026-12-04T07:00:00Z"),
    );
    expect(action).toBe("https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/");
    expect(fields.pp_TxnDateTime).toBe("20261204120000"); // Asia/Karachi = UTC+5
    expect(fields.pp_TxnExpiryDateTime).toBe("20261205120000");
    expect(fields.pp_Amount).toBe("150000");
    expect(fields.pp_Description).not.toMatch(/[<>]/);
    expect(verifyJazzcashHash(fields, SALT)).toBe(true);
    expect(verifyJazzcashHash({ ...fields, pp_Amount: "100" }, SALT)).toBe(false);
    expect(verifyJazzcashHash(fields, "other-salt")).toBe(false);
    expect(verifyJazzcashHash({ ...fields, pp_SecureHash: fields.pp_SecureHash.toLowerCase() }, SALT)).toBe(true);
    expect(verifyJazzcashHash({ ...fields, pp_SecureHash: "" }, SALT)).toBe(false);
    expect(verifyJazzcashHash({ ...fields, pp_SecureHash: "ABC" }, SALT)).toBe(false);
  });

  it("live mode posts to the live host; non-PKR is refused", () => {
    const ctx = { settings: { merchantId: "MC1", password: "pw", integritySalt: SALT, mode: "live" }, appUrl: "https://shop.test" };
    expect(buildJazzcashForm({ number: "A-1", amount: 100, currency: "PKR", description: "x", txnRef: "T1" }, ctx).action).toMatch(/^https:\/\/payments\.jazzcash\.com\.pk\//);
    expect(() => buildJazzcashForm({ number: "A-1", amount: 100, currency: "USD", description: "x", txnRef: "T1" }, ctx)).toThrow();
  });

  it("txn ref is deterministic, unique per order and at most 20 characters", () => {
    const a = jazzcashTxnRef({ id: "00000000-0000-0000-0000-000000000001", number: "ORD-12345678" });
    const b = jazzcashTxnRef({ id: "00000000-0000-0000-0000-000000000002", number: "ORD-12345678" });
    expect(a).toBe(jazzcashTxnRef({ id: "00000000-0000-0000-0000-000000000001", number: "ORD-12345678" }));
    expect(a).not.toBe(b);
    expect(a.length).toBeLessThanOrEqual(20);
    expect(jazzcashTxnRef({ id: "x", number: "A-VERY-LONG-ORDER-NUMBER-123456789" }).length).toBeLessThanOrEqual(20);
    expect(karachiTimestamp(new Date("2026-12-31T20:30:00Z"))).toBe("20270101013000");
  });
});

describe("JazzCash return (database)", () => {
  let db: DB;
  let close: () => Promise<void>;
  const address: s.AddressJson = { name: "Ali", line1: "1 Mall Rd", city: "London", postcode: "N1 1AA", country: "GB" };

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await saveProviderSettings(db, "jazzcash", { enabled: true, values: { merchantId: "MC1", password: "pw", integritySalt: SALT, mode: "sandbox" } });
  });
  afterAll(async () => close?.());

  let n = 0;
  async function jazzOrder() {
    const id = `jc-${++n}`;
    await db.insert(s.user).values({ id, name: id, email: `${id}@example.com`, emailVerified: true }).onConflictDoNothing();
    const [v] = await db.select().from(s.variants).where(sql`${s.variants.stock} >= 5`).orderBy(s.variants.id).limit(1);
    const [rate] = await db.select().from(s.shippingRates).where(eq(s.shippingRates.name, "Standard delivery"));
    const placed = await placeOrder(db, {
      user: { id, email: `${id}@example.com` },
      lines: [{ variantId: v.id, qty: 1 }],
      address,
      shippingRateId: rate.id,
      paymentMethod: "jazzcash",
      currency: "PKR",
      idempotencyKey: `jc-idem-${Date.now()}-${n}-abcdef`,
    });
    return { userId: id, placed };
  }

  /** What JazzCash posts back, signed with the salt (or not). */
  function response(order: typeof s.orders.$inferSelect, over: Record<string, string> = {}, salt = SALT) {
    const f: Record<string, string> = {
      pp_Amount: String(order.chargeTotal),
      pp_BillReference: order.number,
      pp_Language: "EN",
      pp_MerchantID: "MC1",
      pp_ResponseCode: "000",
      pp_ResponseMessage: "Thank you for Using JazzCash, your transaction was successful.",
      pp_RetreivalReferenceNo: "123456",
      pp_TxnCurrency: "PKR",
      pp_TxnDateTime: "20261204120000",
      pp_TxnRefNo: order.paymentRef!,
      pp_TxnType: "MWALLET",
      pp_Version: "1.1",
      ppmpf_1: "",
      ...over,
    };
    f.pp_SecureHash = jazzcashHash(f, salt);
    return f;
  }

  it("redirects to our start page, which posts the DB amount to JazzCash for the owner only", async () => {
    const { userId, placed } = await jazzOrder();
    expect(placed.order.chargeCurrency).toBe("PKR");
    expect(placed.order.paymentStatus).toBe("pending");
    expect(placed.payment).toMatchObject({ type: "redirect" });
    expect(placed.payment.type === "redirect" && placed.payment.url).toContain(`/api/payments/jazzcash/start?order=${placed.order.number}`);
    expect(placed.order.paymentRef).toBe(jazzcashTxnRef(placed.order));

    const page = await jazzcashStartPage(db, placed.order.number, userId);
    expect(page.ok).toBe(true);
    if (!page.ok) return;
    expect(page.html).toContain('action="https://sandbox.jazzcash.com.pk/');
    expect(page.html).toContain(`name="pp_Amount" value="${placed.order.chargeTotal}"`);
    expect(page.html).toContain(`name="pp_TxnRefNo" value="${placed.order.paymentRef}"`);
    expect(page.html).toContain("Continue to JazzCash");
    expect((await jazzcashStartPage(db, placed.order.number, "someone-else")).ok).toBe(false);
  });

  it("a valid signature with code 000 marks the order paid, once", async () => {
    const { placed } = await jazzOrder();
    const r = await handleJazzcashReturn(db, response(placed.order));
    expect(r).toMatchObject({ ok: true, outcome: "paid", orderNumber: placed.order.number });
    const [o] = await db.select().from(s.orders).where(eq(s.orders.id, placed.order.id));
    expect(o.paymentStatus).toBe("paid");
    const again = await handleJazzcashReturn(db, response(placed.order));
    expect(again).toMatchObject({ ok: true, outcome: "duplicate" });
  });

  it("rejects a bad or missing signature and changes nothing", async () => {
    const { placed } = await jazzOrder();
    const forged = { ...response(placed.order), pp_ResponseCode: "000", pp_Amount: "1" };
    expect(await handleJazzcashReturn(db, forged)).toEqual({ ok: false, reason: "bad_signature" });
    expect(await handleJazzcashReturn(db, response(placed.order, {}, "wrong-salt"))).toEqual({ ok: false, reason: "bad_signature" });
    const { pp_SecureHash: _drop, ...unsigned } = response(placed.order);
    void _drop;
    expect(await handleJazzcashReturn(db, unsigned)).toEqual({ ok: false, reason: "bad_signature" });
    const [o] = await db.select().from(s.orders).where(eq(s.orders.id, placed.order.id));
    expect(o.paymentStatus).toBe("pending");
  });

  it("an amount that differs from the order is not marked paid", async () => {
    const { placed } = await jazzOrder();
    const r = await handleJazzcashReturn(db, response(placed.order, { pp_Amount: String(placed.order.chargeTotal - 100) }));
    expect(r).toMatchObject({ ok: true, outcome: "mismatch" });
    const [o] = await db.select().from(s.orders).where(eq(s.orders.id, placed.order.id));
    expect(o.paymentStatus).not.toBe("paid");
  });

  it("a declined code cancels the order; a pending code changes nothing; a foreign txn ref is ignored", async () => {
    const declined = await jazzOrder();
    expect(await handleJazzcashReturn(db, response(declined.placed.order, { pp_ResponseCode: "199" }))).toMatchObject({ ok: true, outcome: "failed" });
    const [d] = await db.select().from(s.orders).where(eq(s.orders.id, declined.placed.order.id));
    expect(d.status).toBe("cancelled");

    const pending = await jazzOrder();
    expect(await handleJazzcashReturn(db, response(pending.placed.order, { pp_ResponseCode: "124" }))).toMatchObject({ ok: true, outcome: "pending" });

    expect(await handleJazzcashReturn(db, response(pending.placed.order, { pp_TxnRefNo: "TSOMETHINGELSE" }))).toMatchObject({ ok: true, outcome: "unknown_order" });
    const [p] = await db.select().from(s.orders).where(eq(s.orders.id, pending.placed.order.id));
    expect(p.paymentStatus).toBe("pending");
  });

  it("is registered as an online PKR plugin", () => {
    expect(getPlugin("jazzcash")).toBe(jazzcash);
    expect(jazzcash.currencies).toEqual(["PKR"]);
  });
});
