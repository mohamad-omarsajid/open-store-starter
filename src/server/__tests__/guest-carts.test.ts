import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { convertGuestCart, isGuestCartId, linkGuestCart, purgeGuestCarts, recordGuestCart } from "../cart/service";
import { report } from "../admin/reports";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

const id = (n: number) => `guestcart${String(n).padStart(15, "0")}`;
const old = (gid: string, hoursAgo: number) =>
  db
    .update(s.guestCarts)
    .set({ updatedAt: sql`now() - make_interval(hours => ${hoursAgo})` })
    .where(eq(s.guestCarts.id, gid));

describe("guest abandoned carts", () => {
  it("counts only idle, unconverted, signed-out guest carts", async () => {
    expect(isGuestCartId(id(1))).toBe(true);
    expect(isGuestCartId("x';drop")).toBe(false);
    const [v] = await db.select().from(s.variants).limit(1);
    const lines = [{ variantId: v.id, qty: 2 }];
    for (const n of [1, 2, 3, 4, 5]) await recordGuestCart(db, id(n), lines, 5000);
    await recordGuestCart(db, id(6), [], 0); // emptied cart
    for (const n of [1, 2, 3, 4, 6]) await old(id(n), 3);
    await linkGuestCart(db, id(2), "someone"); // signed in: account cart counts instead
    await convertGuestCart(db, id(3), "order-1", "someone"); // bought
    // id(4) idle 3h -> abandoned; id(5) touched just now -> still shopping

    const r = await report(db, { from: new Date(Date.now() - 86400_000), to: new Date(Date.now() + 60_000) }, { compare: false });
    expect(r.abandonedCarts).toMatchObject({ guestCarts: 2, guestValue: 10000 });
    expect(r.abandonedCarts.carts).toBe(r.abandonedCarts.guestCarts + r.abandonedCarts.signedInCarts);
    expect(r.summary.join(" ")).toMatch(/from guests/);

    // A converted cart is not reopened by a later quote on the same device.
    await recordGuestCart(db, id(3), lines, 9999);
    const conv = await db.query.guestCarts.findFirst({ where: eq(s.guestCarts.id, id(3)) });
    expect(conv!.subtotal).toBe(5000);

    await old(id(1), 24 * 90);
    expect(await purgeGuestCarts(db, 60)).toBe(1);
  });
});
