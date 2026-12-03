import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { placeOrder, quoteCheckout } from "../checkout/service";
import { expireStaleOrders, markPaidOffline } from "../orders/service";
import { orderView } from "../orders/queries";
import {
  createManualMethod,
  deleteManualMethod,
  isManualId,
  listManualMethods,
  manualMethodInput,
  updateManualMethod,
} from "../payments/manual";
import { getBuiltinPlugin, getPlugin, isOfflineProvider } from "../payments/plugins";
import { saveProviderSettings } from "../payments/config";

process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";

describe("manual payment method validation", () => {
  const ok = { name: "Bank transfer", instructions: "Meezan Bank\nAccount 0123 4567 8901\nUse your order number as the reference." };

  it("accepts a valid method and normalises countries", () => {
    const r = manualMethodInput.parse({ ...ok, countries: ["pk", "PK", " gb "] });
    expect(r).toEqual({ ...ok, countries: ["PK", "GB"], enabled: true });
  });

  it("rejects empty, too long, control characters, bad countries and unknown keys", () => {
    expect(manualMethodInput.safeParse({ ...ok, name: "  " }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, name: "x".repeat(61) }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, name: "Bank\ntransfer" }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, instructions: "" }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, instructions: "x".repeat(1001) }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, instructions: "pay\u0000now" }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, countries: ["Pakistan"] }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, countries: Array(251).fill("PK") }).success).toBe(false);
    expect(manualMethodInput.safeParse({ ...ok, id: "manual:evil" }).success).toBe(false);
  });

  it("only well-formed manual ids resolve to an offline plugin", () => {
    expect(isManualId("manual:bank-transfer-1a2b3c")).toBe(true);
    expect(isManualId("manual:")).toBe(false);
    expect(isManualId("manual:../x")).toBe(false);
    expect(isManualId("manual:UPPER")).toBe(false);
    expect(getPlugin("manual:bank-transfer-1a2b3c")?.kind).toBe("offline");
    expect(getBuiltinPlugin("manual:bank-transfer-1a2b3c")).toBeUndefined();
    expect(isOfflineProvider("cod")).toBe(true);
    expect(isOfflineProvider("stripe")).toBe(false);
  });
});

describe("manual payment methods at checkout (database)", () => {
  let db: DB;
  let close: () => Promise<void>;
  const address: s.AddressJson = { name: "Sara", line1: "1 High St", city: "London", postcode: "N1 1AA", country: "GB" };

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  afterAll(async () => close?.());

  async function lineAndRate() {
    const [v] = await db.select().from(s.variants).where(sql`${s.variants.stock} >= 5`).orderBy(s.variants.id).limit(1);
    const [rate] = await db.select().from(s.shippingRates).where(eq(s.shippingRates.name, "Standard delivery"));
    return { lines: [{ variantId: v.id, qty: 1 }], shippingRateId: rate.id };
  }

  it("create, list, update, delete", async () => {
    const m = await createManualMethod(db, { name: "EasyPaisa", instructions: "Send to 0300 0000000 (Kiosk)", countries: ["PK"] });
    expect(m.id).toMatch(/^manual:easypaisa-[0-9a-f]{6}$/);
    expect((await listManualMethods(db)).map((x) => x.id)).toContain(m.id);
    const u = await updateManualMethod(db, m.id, { name: "EasyPaisa wallet", instructions: "Send to 0300 0000000", countries: [], enabled: false });
    expect(u).toMatchObject({ name: "EasyPaisa wallet", enabled: false, countries: [] });
    await deleteManualMethod(db, m.id);
    expect((await listManualMethods(db)).map((x) => x.id)).not.toContain(m.id);
    await expect(updateManualMethod(db, m.id, { name: "x", instructions: "y" })).rejects.toThrow();
    // Built-in settings route cannot be used to create manual rows.
    await expect(saveProviderSettings(db, "manual:sneaky-abcdef", { enabled: true })).rejects.toThrow();
  });

  it("listed at checkout with instructions, country limit respected; order stays unpaid until marked paid", async () => {
    const bank = await createManualMethod(db, { name: "Bank transfer", instructions: "IBAN PK00 TEST 0000 0000 0000", countries: ["GB"] });
    const pkOnly = await createManualMethod(db, { name: "JazzCash wallet (manual)", instructions: "Send to 0301 0000000", countries: ["PK"] });
    const off = await createManualMethod(db, { name: "Switched off", instructions: "n/a", enabled: false });

    const id = "manual-buyer";
    await db.insert(s.user).values({ id, name: id, email: `${id}@example.com`, emailVerified: true }).onConflictDoNothing();
    const { lines, shippingRateId } = await lineAndRate();

    const quote = await quoteCheckout(db, { lines, destination: { country: "GB" }, userId: id });
    const opts = Object.fromEntries(quote.paymentOptions.map((o) => [o.id, o]));
    expect(opts[bank.id]).toMatchObject({ name: "Bank transfer", kind: "offline", available: true, instructions: bank.instructions });
    expect(opts[pkOnly.id]).toMatchObject({ available: false });
    expect(opts[off.id]).toBeUndefined();

    await expect(
      placeOrder(db, { user: { id, email: `${id}@example.com` }, lines, address, shippingRateId, paymentMethod: pkOnly.id, idempotencyKey: `m-${Date.now()}-1-abcdef` }),
    ).rejects.toThrow();

    const placed = await placeOrder(db, {
      user: { id, email: `${id}@example.com` },
      lines,
      address,
      shippingRateId,
      paymentMethod: bank.id,
      idempotencyKey: `m-${Date.now()}-2-abcdef`,
    });
    expect(placed.payment.type).toBe("none");
    expect(placed.order.paymentProvider).toBe(bank.id);
    expect(placed.order.paymentStatus).toBe("unpaid");

    const view = await orderView(db, placed.order, { includeAddress: true });
    expect(view.paymentMethodName).toBe("Bank transfer");
    expect(view.paymentInstructions).toBe(bank.instructions);
    expect((await orderView(db, placed.order, { includeAddress: false })).paymentInstructions).toBeNull();

    // Never auto-cancelled like an abandoned card payment.
    await db.update(s.orders).set({ createdAt: new Date(Date.now() - 7 * 86400_000) }).where(eq(s.orders.id, placed.order.id));
    await expireStaleOrders(db, 60);
    const [still] = await db.select().from(s.orders).where(eq(s.orders.id, placed.order.id));
    expect(still.status).toBe("placed");

    const r = await markPaidOffline(db, placed.order.id, "admin:test");
    expect(r.changed).toBe(true);
    expect(r.order.paymentStatus).toBe("paid");

    // Deleting the method keeps old orders readable.
    await deleteManualMethod(db, bank.id);
    const after = await orderView(db, r.order, { includeAddress: true });
    expect(after.paymentMethodName).toBe("Bank transfer");
  });
});

describe("manual method ids fit the checkout request schema", () => {
  it("a long name still gives an id placeOrderSchema accepts", async () => {
    const { placeOrderSchema } = await import("../checkout/schemas");
    const { db, close } = await createTestDb({ seed: false });
    try {
      const m = await createManualMethod(db, { name: "A very long payment method name that goes on and on", instructions: "x" });
      expect(m.id.length).toBeLessThanOrEqual(40);
      expect(isManualId(m.id)).toBe(true);
      for (const paymentMethod of [m.id, "jazzcash"]) {
        const r = placeOrderSchema.safeParse({ shippingRateId: "r1", paymentMethod, idempotencyKey: "k".repeat(20) });
        expect(r.success).toBe(true);
      }
    } finally {
      await close();
    }
  });
});
