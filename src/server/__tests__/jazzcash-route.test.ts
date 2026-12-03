import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { jazzcashHash } from "../../../plugins/payments/jazzcash";
import { placeOrder } from "../checkout/service";
import { saveProviderSettings } from "../payments/config";

process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";
process.env.APP_URL = "https://shop.test";

/** The route handler runs against the in-memory database. */
const holder: { db: DB | null } = { db: null };
vi.mock("@/db", () => ({ getDb: () => holder.db, hasDatabase: () => true }));
vi.mock("@/server/orders/notify", () => ({ notifyOrder: async () => {} }));
vi.mock("@/server/cache", () => ({ invalidateCatalog: () => {} }));

const SALT = "route-salt";
let close: () => Promise<void>;

beforeAll(async () => {
  const t = await createTestDb();
  holder.db = t.db;
  close = t.close;
  await saveProviderSettings(t.db, "jazzcash", { enabled: true, values: { merchantId: "MC1", password: "pw", integritySalt: SALT } });
});
afterAll(async () => close?.());

async function order() {
  const db = holder.db!;
  const id = `route-${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(s.user).values({ id, name: id, email: `${id}@example.com`, emailVerified: true });
  const [v] = await db.select().from(s.variants).where(sql`${s.variants.stock} >= 5`).orderBy(s.variants.id).limit(1);
  const [rate] = await db.select().from(s.shippingRates).where(eq(s.shippingRates.name, "Standard delivery"));
  const placed = await placeOrder(db, {
    user: { id, email: `${id}@example.com` },
    lines: [{ variantId: v.id, qty: 1 }],
    address: { name: "A", line1: "1 St", city: "London", postcode: "N1 1AA", country: "GB" },
    shippingRateId: rate.id,
    paymentMethod: "jazzcash",
    currency: "PKR",
    idempotencyKey: `${id}-idempotency-key`,
  });
  return placed.order;
}

function post(fields: Record<string, string>) {
  return new Request("https://shop.test/api/payments/jazzcash/return", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://sandbox.jazzcash.com.pk" },
    body: new URLSearchParams(fields).toString(),
  });
}

describe("POST /api/payments/jazzcash/return", () => {
  it("parses the form, verifies the hash, marks paid and 303s to the order page", async () => {
    const { POST } = await import("@/app/api/payments/jazzcash/return/route");
    const o = await order();
    const f: Record<string, string> = {
      pp_Amount: String(o.chargeTotal),
      pp_BillReference: o.number,
      pp_ResponseCode: "000",
      pp_ResponseMessage: "Thank you for Using JazzCash, your transaction was successful.",
      pp_TxnCurrency: "PKR",
      pp_TxnRefNo: o.paymentRef!,
      pp_Version: "1.1",
    };
    f.pp_SecureHash = jazzcashHash(f, SALT);
    const res = await POST(post(f));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`https://shop.test/checkout/complete?order=${o.number}`);
    const [after] = await holder.db!.select().from(s.orders).where(eq(s.orders.id, o.id));
    expect(after.paymentStatus).toBe("paid");
  });

  it("answers 400 to a bad signature", async () => {
    const { POST } = await import("@/app/api/payments/jazzcash/return/route");
    const o = await order();
    const res = await POST(post({ pp_BillReference: o.number, pp_TxnRefNo: o.paymentRef!, pp_ResponseCode: "000", pp_Amount: String(o.chargeTotal), pp_SecureHash: "0".repeat(64) }));
    expect(res.status).toBe(400);
    const [after] = await holder.db!.select().from(s.orders).where(eq(s.orders.id, o.id));
    expect(after.paymentStatus).toBe("pending");
  });
});
