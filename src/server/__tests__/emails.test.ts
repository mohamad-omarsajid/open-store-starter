import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";

const sent: { to: string; subject: string; text: string; html: string }[] = [];
vi.mock("../email/send", () => ({ sendEmail: async (m: (typeof sent)[number]) => (sent.push(m), { ok: true }) }));

import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { siteDefaults } from "@/config/site";
import { placeOrder } from "../checkout/service";
import { cancelOrder, changeStatus } from "../orders/service";
import { notifyOrder } from "../orders/notify";
import { updateSetting } from "../settings";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

async function order(userId: string, key: string) {
  await db
    .insert(s.user)
    .values({ id: userId, name: userId, email: `${userId}@example.com`, emailVerified: true })
    .onConflictDoNothing();
  const [v] = await db
    .select()
    .from(s.variants)
    .where(sql`${s.variants.stock} >= 2`)
    .orderBy(sql`${s.variants.stock} desc`)
    .limit(1);
  const [rate] = await db.select().from(s.shippingRates).where(eq(s.shippingRates.name, "Standard delivery"));
  return (
    await placeOrder(db, {
      user: { id: userId, email: `${userId}@example.com` },
      lines: [{ variantId: v.id, qty: 1 }],
      address: { name: "Ali <b>Raza</b>", line1: "1 St", city: "Lahore", postcode: "54000", country: "GB" },
      shippingRateId: rate.id,
      paymentMethod: "cod",
      idempotencyKey: key,
    })
  ).order;
}

describe("status emails", () => {
  it("one email per status change, with the site brand and escaped customer text", async () => {
    await updateSetting(db, "site", { ...siteDefaults, brand: { ...siteDefaults.brand, name: "Loom & Thread" } });
    const o = await order("mail-1", "email-test-key-0000001");
    await notifyOrder(db, o.id);
    await notifyOrder(db, o.id); // no duplicates
    for (const st of ["confirmed", "packed", "shipped", "delivered"] as const) {
      await changeStatus(db, o.id, st, {
        actor: "admin",
        courier: st === "shipped" ? "TCS" : undefined,
        trackingNumber: st === "shipped" ? "TCS123456" : undefined,
      });
      await notifyOrder(db, o.id);
    }
    const mine = sent.filter((m) => m.to === "mail-1@example.com");
    expect(mine.map((m) => m.subject.split(": ").pop())).toEqual(["Placed", "Confirmed", "Packed", "Shipped", "Delivered"]);
    expect(mine.every((m) => m.subject.includes("Loom & Thread"))).toBe(true);
    expect(mine[3].text).toContain("TCS123456");
    expect(mine[0].html).toContain("Ali &lt;b&gt;Raza&lt;/b&gt;");
    expect(mine[0].html).not.toContain("<b>Raza</b>");

    const o2 = await order("mail-2", "email-test-key-0000002");
    await cancelOrder(db, o2.id, { actor: "admin", reason: "Out of stock" });
    await notifyOrder(db, o2.id);
    expect(sent.filter((m) => m.to === "mail-2@example.com").map((m) => m.subject.split(": ").pop())).toEqual(["Placed", "Cancelled"]);
  });
});
