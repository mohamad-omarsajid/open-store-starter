import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { checkAdmin, enableTotp, startTotpSetup, verifyTotp } from "../auth/admin";
import { adminPasswordLogin, changeAdminPassword, initialPassword } from "../auth/admin-password";
import { updateSetting } from "../settings";
import { codeAt, currentStep, verifyCode, base32Decode, base32Encode } from "../auth/totp";
import { placeOrder } from "../checkout/service";
import { changeStatus, markPaidOffline } from "../orders/service";
import { refundOrder } from "../admin/orders";
import { createReview, setReviewStatus, canReview } from "../reviews/service";
import { createProduct, updateProduct, importProductsCsv, exportProductsCsvRows, adjustStock, csvColumns } from "../admin/products";
import { parseCsv, toCsv } from "../admin/csv";
import { report, dashboard } from "../admin/reports";
import { listProducts } from "../catalog/queries";
import { emptyFilters } from "@/lib/filters";

process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";
process.env.ADMIN_EMAIL = "Owner@Example.com";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

async function adminFixture() {
  await db.insert(s.user).values({ id: "admin-1", name: "Owner", email: "owner@example.com", emailVerified: true, role: "admin" }).onConflictDoNothing();
  await db
    .insert(s.session)
    .values({ id: "sess-1", token: "tok-1", userId: "admin-1", expiresAt: new Date(Date.now() + 3600_000) })
    .onConflictDoNothing();
  return { user: { id: "admin-1", email: "owner@example.com", role: "admin", blocked: false }, session: { id: "sess-1", createdAt: new Date() } };
}

/** The fixture session signed in with the admin password, and the admin has chosen their own. */
async function passwordFixture() {
  const a = await adminFixture();
  await db.insert(s.adminPasswordSession).values({ sessionId: "sess-1" }).onConflictDoNothing();
  await db
    .insert(s.account)
    .values({ id: "acc-pw", accountId: "admin-1", providerId: "admin-password", userId: "admin-1", password: "x" })
    .onConflictDoNothing();
  return a;
}

const localReq = () => new Request("http://localhost:3000/api/admin-login", { headers: { host: "localhost:3000" } });

describe("TOTP", () => {
  it("round-trips base32 and matches RFC 6238 test vector", () => {
    const secret = base32Encode(Buffer.from("12345678901234567890"));
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
    // RFC 6238 Appendix B: T=59s -> 94287082 (8 digits) -> last 6 = 287082
    expect(codeAt(secret, Math.floor(59 / 30))).toBe("287082");
  });

  it("accepts ±1 step and refuses replays", () => {
    const secret = base32Encode(Buffer.from("abcdefghijabcdefghij"));
    const step = currentStep();
    expect(verifyCode(secret, codeAt(secret, step))).toBe(step);
    expect(verifyCode(secret, codeAt(secret, step - 1))).toBe(step - 1);
    expect(verifyCode(secret, codeAt(secret, step - 3))).toBeNull();
    expect(verifyCode(secret, codeAt(secret, step), { lastUsedStep: step })).toBeNull();
  });
});

describe("admin guard", () => {
  it("refuses guests, other emails, and sessions that didn't use the admin password", async () => {
    await expect(checkAdmin(db, null)).rejects.toMatchObject({ code: "login_required" });
    await db.insert(s.user).values({ id: "cust-x", name: "X", email: "x@example.com", emailVerified: true }).onConflictDoNothing();
    await expect(
      checkAdmin(db, { user: { id: "cust-x", email: "x@example.com", role: "customer", blocked: false }, session: { id: "s", createdAt: new Date() } }),
    ).rejects.toMatchObject({ code: "not_admin" });
    const a = await adminFixture();
    // e.g. a Google or shop sign-in with the admin's email: not an admin-password session.
    await expect(checkAdmin(db, a)).rejects.toMatchObject({ code: "login_required" });
  });

  it("requires the admin role in the database, not just the email", async () => {
    const a = await passwordFixture();
    await db.update(s.user).set({ role: "customer" }).where(eq(s.user.id, "admin-1"));
    await expect(checkAdmin(db, a)).rejects.toMatchObject({ code: "not_admin" });
    await db.update(s.user).set({ role: "admin" }).where(eq(s.user.id, "admin-1"));
  });

  it("keeps an admin-password session signed in (no timer)", async () => {
    const a = await passwordFixture();
    await expect(checkAdmin(db, { ...a, session: { id: "sess-1", createdAt: new Date(Date.now() - 90 * 86400_000) } })).resolves.toBeTruthy();
  });

  it("when the owner requires 2FA: setup, then a 2FA check, then a fresh check for sensitive actions", async () => {
    const a = await passwordFixture();
    await expect(checkAdmin(db, a)).resolves.toBeTruthy(); // the authenticator is optional by default
    await updateSetting(db, "security", { adminTotpRequired: true });
    await expect(checkAdmin(db, a)).rejects.toMatchObject({ code: "2fa_setup_required" });
    await expect(checkAdmin(db, a, { allowWithoutTotp: true })).resolves.toBeTruthy();

    const { secret } = await startTotpSetup(db, { id: "admin-1", email: "owner@example.com" }, "Test");
    await expect(enableTotp(db, "admin-1", "sess-1", "000000")).rejects.toMatchObject({ code: "bad_code" });
    const { backupCodes } = await enableTotp(db, "admin-1", "sess-1", codeAt(secret, currentStep()));
    expect(backupCodes).toHaveLength(8);
    await expect(checkAdmin(db, a)).resolves.toBeTruthy(); // setup counts as the check for this session

    // A new session must pass 2FA again.
    await db.insert(s.session).values({ id: "sess-2", token: "tok-2", userId: "admin-1", expiresAt: new Date(Date.now() + 3600_000) });
    await db.insert(s.adminPasswordSession).values({ sessionId: "sess-2" });
    const a2 = { ...a, session: { id: "sess-2", createdAt: new Date() } };
    await expect(checkAdmin(db, a2)).rejects.toMatchObject({ code: "2fa_required" });
    await verifyTotp(db, "admin-1", "sess-2", { backupCode: backupCodes[0] });
    await expect(checkAdmin(db, a2, { sensitive: true })).resolves.toBeTruthy();
    // Backup codes are single use.
    await expect(verifyTotp(db, "admin-1", "sess-2", { backupCode: backupCodes[0] })).rejects.toMatchObject({ code: "bad_code" });

    // Sensitive actions need a check from the last few minutes.
    await db
      .update(s.adminStepUp)
      .set({ verifiedAt: new Date(Date.now() - 30 * 60_000) })
      .where(eq(s.adminStepUp.sessionId, "sess-2"));
    await expect(checkAdmin(db, a2)).resolves.toBeTruthy();
    await expect(checkAdmin(db, a2, { sensitive: true })).rejects.toMatchObject({ code: "2fa_fresh_required" });
  });
});

async function codOrder(userId: string) {
  await db
    .insert(s.user)
    .values({ id: userId, name: "Ada Lovelace", email: `${userId}@example.com`, emailVerified: true })
    .onConflictDoNothing();
  const [v] = await db
    .select()
    .from(s.variants)
    .where(sql`${s.variants.stock} >= 3`)
    .orderBy(sql`${s.variants.stock} desc`, s.variants.id)
    .limit(1);
  const [rate] = await db.select().from(s.shippingRates).where(eq(s.shippingRates.name, "Standard delivery"));
  const { order } = await placeOrder(db, {
    user: { id: userId, email: `${userId}@example.com` },
    lines: [{ variantId: v?.id ?? (await db.select().from(s.variants).limit(1))[0].id, qty: 1 }],
    address: { name: "Ada Lovelace", line1: "1 St", city: "London", postcode: "N1", country: "GB" },
    shippingRateId: rate.id,
    paymentMethod: "cod",
    idempotencyKey: `${userId}-key-0000000000`,
  });
  return order;
}

describe("reviews", () => {
  it("only verified buyers can review, once; hiding updates the rating", async () => {
    const order = await codOrder("reviewer");
    const [item] = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id));
    const input = { productId: item.productId!, rating: 1, title: "", body: "Meh", photos: [] };
    await expect(createReview(db, { id: "reviewer", name: "Ada Lovelace" }, input)).rejects.toMatchObject({ code: "not_verified_buyer" });

    for (const st of ["confirmed", "packed", "shipped", "delivered"] as const) await changeStatus(db, order.id, st, { actor: "admin" });
    expect((await canReview(db, "reviewer", item.productId!)).canReview).toBe(true);

    const before = await db.query.products.findFirst({ where: eq(s.products.id, item.productId!) });
    const { review } = await createReview(db, { id: "reviewer", name: "Ada Lovelace" }, input);
    expect(review.authorName).toBe("Ada L.");
    const after = await db.query.products.findFirst({ where: eq(s.products.id, item.productId!) });
    expect(after!.reviewCount).toBe(before!.reviewCount + 1);
    await expect(createReview(db, { id: "reviewer", name: "Ada" }, input)).rejects.toMatchObject({ code: "already_reviewed" });

    await setReviewStatus(db, review.id, "hidden");
    const hidden = await db.query.products.findFirst({ where: eq(s.products.id, item.productId!) });
    expect(hidden!.reviewCount).toBe(before!.reviewCount);
    expect(hidden!.ratingAvg).toBeCloseTo(before!.ratingAvg, 5);
  });
});

describe("refunds", () => {
  it("refunds a paid COD order partially, then fully, with restock", async () => {
    const order = await codOrder("refundee");
    await expect(refundOrder(db, order.id, {}, { userId: "admin-1", email: "owner@example.com" })).rejects.toMatchObject({ code: "not_paid" });
    for (const st of ["confirmed", "packed", "shipped", "delivered"] as const) await changeStatus(db, order.id, st, { actor: "admin" });
    await markPaidOffline(db, order.id, "admin");
    const [item] = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id));
    const stockBefore = (await db.query.variants.findFirst({ where: eq(s.variants.id, item.variantId!) }))!.stock;

    const part = await refundOrder(db, order.id, { amount: 100, reason: "scuffed" }, { userId: "admin-1", email: "owner@example.com" });
    expect(part).toMatchObject({ status: "succeeded", paymentStatus: "partially_refunded" });
    await expect(refundOrder(db, order.id, { amount: order.total }, { userId: "admin-1", email: "owner@example.com" })).rejects.toMatchObject({
      code: "bad_amount",
    });

    const rest = await refundOrder(db, order.id, { restock: true }, { userId: "admin-1", email: "owner@example.com" });
    expect(rest).toMatchObject({ paymentStatus: "refunded", amount: order.total - 100 });
    const o = await db.query.orders.findFirst({ where: eq(s.orders.id, order.id) });
    expect(o).toMatchObject({ status: "refunded", refunded: order.total });
    expect((await db.query.variants.findFirst({ where: eq(s.variants.id, item.variantId!) }))!.stock).toBe(stockBefore + item.qty);
  });
});

describe("product admin", () => {
  const base = {
    slug: "test-overshirt",
    name: "Linen Overshirt",
    brand: "Loom",
    categoryId: "shirts",
    status: "active" as const,
    featured: false,
    summary: "",
    description: "",
    details: [],
    tags: ["overshirt", "linen"],
    keywords: ["layer"],
    optionName: "Size",
    attributes: { audience: ["men"] },
    images: [{ url: "https://res.cloudinary.com/demo/overshirt.jpg", alt: "A linen overshirt" }],
    variants: [{ label: "M", sku: "OVS-1", price: 4500, stock: 3, weightGrams: 1200 }],
  };

  it("creates a searchable product and keeps stock history", async () => {
    const p = await createProduct(db, base, "admin-1");
    const hits = await listProducts(db, { ...emptyFilters, q: "linen overshirt" });
    expect(hits.map((h) => h.id)).toContain(p.id);
    const v = await db.query.variants.findFirst({ where: eq(s.variants.sku, "OVS-1") });
    await adjustStock(db, { variantId: v!.id, delta: 5, reason: "restock", actorUserId: "admin-1" });
    await expect(adjustStock(db, { variantId: v!.id, delta: -100, reason: "adjustment", actorUserId: "admin-1" })).rejects.toMatchObject({
      code: "negative_stock",
    });
    const moves = await db.select().from(s.stockMovements).where(eq(s.stockMovements.variantId, v!.id));
    expect(moves.map((m) => m.delta).sort()).toEqual([3, 5]);
  });

  it("rejects duplicate slugs and SKUs used elsewhere, archives removed variants", async () => {
    await expect(createProduct(db, { ...base, variants: [{ ...base.variants[0], sku: "OVS-X" }] }, null)).rejects.toMatchObject({ code: "slug_taken" });
    await expect(createProduct(db, { ...base, slug: "other-overshirt" }, null)).rejects.toMatchObject({ code: "sku_taken" });
    const p = await db.query.products.findFirst({ where: eq(s.products.slug, "test-overshirt") });
    await updateProduct(db, p!.id, { variants: [{ label: "L", sku: "OVS-2", price: 4700, weightGrams: 1200 }] }, null);
    const old = await db.query.variants.findFirst({ where: eq(s.variants.sku, "OVS-1") });
    expect(old!.archived).toBe(true);
  });

  it("CSV export -> import round-trips, with validation errors per row", async () => {
    const rows = await exportProductsCsvRows(db);
    const csv = toCsv(rows, csvColumns);
    const parsed = parseCsv(csv);
    expect(parsed.length).toBe(rows.length);
    const dry = await importProductsCsv(db, parsed, { dryRun: true, actorUserId: null });
    expect(dry.errors).toEqual([]);
    const edited = parsed.map((r) => (r.sku === "OVS-2" ? { ...r, price: "49.99", name: 'Overshirt, "L"' } : r));
    edited.push({ ...edited[0], slug: "bad-row", sku: "BAD-1", price: "abc" });
    const res = await importProductsCsv(db, edited, { dryRun: false, actorUserId: null });
    expect(res.errors.length).toBe(1);
    expect(res.updated).toBeGreaterThan(0);
    const v = await db.query.variants.findFirst({ where: eq(s.variants.sku, "OVS-2") });
    expect(v!.price).toBe(4999);
    const p = await db.query.products.findFirst({ where: eq(s.products.slug, "test-overshirt") });
    expect(p!.name).toBe('Overshirt, "L"');
  });

  it("CSV cells can't smuggle spreadsheet formulas", () => {
    expect(toCsv([{ a: "=HYPERLINK(1)" }])).toContain("'=HYPERLINK(1)");
  });
});

describe("dashboard and reports", () => {
  it("explains numbers with comparisons and alerts", async () => {
    const d = await dashboard(db);
    expect(d.today.map((m) => m.key)).toEqual(["revenue", "orders", "aov", "conversion"]);
    expect(d.today[0].explanation).toMatch(/Revenue/);
    expect(d.alerts.some((a) => a.key === "pending_orders" || a.key === "low_stock")).toBe(true);
    const r = await report(db, { from: new Date(Date.now() - 7 * 86400_000), to: new Date(Date.now() + 60_000) }, { compare: true });
    expect(r.totals.orders).toBeGreaterThan(0);
    expect(r.salesOverTime.length).toBeGreaterThanOrEqual(7);
    expect(r.summary.length).toBeGreaterThan(0);
    expect(r.revenueByPaymentMethod[0].method).toBe("cod");
  });
});

describe("review fixes", () => {
  it("a product PATCH only touches the fields that were sent", async () => {
    const { productPatch } = await import("../admin/products");
    const p = await db.query.products.findFirst({ where: eq(s.products.slug, "test-overshirt") });
    const patch = productPatch.parse({ status: "draft" });
    expect(patch).toEqual({ status: "draft" });
    await updateProduct(db, p!.id, patch, null);
    const after = await db.query.products.findFirst({ where: eq(s.products.id, p!.id) });
    expect(after).toMatchObject({ status: "draft", brand: p!.brand, tags: p!.tags });
    const imgs = await db.select().from(s.productImages).where(eq(s.productImages.productId, p!.id));
    expect(imgs.length).toBe(1);
    expect(() => productPatch.parse({ slug: "Bad Slug" })).toThrow();
  });

  it("a refund the gateway refuses leaves the order exactly as it was", async () => {
    const { vi } = await import("vitest");
    const stripePlugin = (await import("../../../plugins/payments/stripe")).default;
    const { saveProviderSettings } = await import("../payments/config");
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_x";
    await saveProviderSettings(db, "stripe", { enabled: true });
    const order = await codOrder("stripe-refundee");
    await db.update(s.orders).set({ paymentProvider: "stripe", paymentStatus: "paid", paymentRef: "pi_1" }).where(eq(s.orders.id, order.id));
    const spy = vi.spyOn(stripePlugin, "refund").mockRejectedValue(new Error("declined"));
    await expect(refundOrder(db, order.id, { amount: 100 }, { userId: "admin-1", email: "owner@example.com" })).rejects.toMatchObject({
      code: "refund_failed",
    });
    spy.mockRestore();
    const o = await db.query.orders.findFirst({ where: eq(s.orders.id, order.id) });
    expect(o).toMatchObject({ refunded: 0, paymentStatus: "paid" });
    const [r] = await db.select().from(s.refunds).where(eq(s.refunds.orderId, order.id));
    expect(r.status).toBe("failed");
  });

  it("turning 2FA off works with one code and switches the requirement off", async () => {
    const { disableTotp } = await import("../auth/admin");
    const { getSetting } = await import("../settings");
    const row = await db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, "admin-1") });
    const { decrypt } = await import("../security/crypto");
    const secret = decrypt(row!.secretEnc);
    // Use the next step so the replay guard (last used step) doesn't block it.
    const code = codeAt(secret, currentStep() + 1);
    const r = await disableTotp(db, "admin-1", "sess-2", code);
    expect(r.warning).toMatch(/off/);
    expect((await getSetting(db, "security")).adminTotpRequired).toBe(false);
    expect(await db.query.adminTotp.findFirst({ where: eq(s.adminTotp.userId, "admin-1") })).toBeUndefined();
  });
});

describe("admin follow-ups", () => {
  it("saving variants without weightGrams keeps the stored weight", async () => {
    const { productPatch } = await import("../admin/products");
    const p = await db.query.products.findFirst({ where: eq(s.products.slug, "test-overshirt") });
    const v = await db.query.variants.findFirst({ where: eq(s.variants.sku, "OVS-2") });
    expect(v!.weightGrams).toBe(1200);
    const patch = productPatch.parse({ variants: [{ id: v!.id, label: "L", sku: "OVS-2", price: 5100 }] });
    await updateProduct(db, p!.id, patch, null);
    const after = await db.query.variants.findFirst({ where: eq(s.variants.sku, "OVS-2") });
    expect(after).toMatchObject({ price: 5100, weightGrams: 1200 });
  });

  it("order list takes several statuses; customers carry their last order number", async () => {
    const { listOrders } = await import("../admin/orders");
    const { listCustomers } = await import("../admin/catalog-admin");
    const all = await listOrders(db, { status: "placed,confirmed,packed", page: 1, pageSize: 100 });
    expect(all.items.every((o) => ["placed", "confirmed", "packed"].includes(o.status))).toBe(true);
    const customers = await listCustomers(db, { page: 1, pageSize: 100 });
    const withOrders = customers.items.find((c) => c.orders > 0)!;
    expect(withOrders.lastOrderNumber).toMatch(/^ORD-\d{8}$/);
    const d = await dashboard(db);
    expect(d.alerts.find((a) => a.key === "pending_orders")?.filter).toEqual({ status: "placed,confirmed,packed" });
  });
});

describe("admin list numbers", () => {
  it("per-row subqueries count the right rows", async () => {
    const { listAdminProducts } = await import("../admin/products");
    const { listCoupons, listCustomers } = await import("../admin/catalog-admin");
    const { listOrders } = await import("../admin/orders");
    const prods = await listAdminProducts(db, { page: 1, pageSize: 100 });
    const p1 = prods.items.find((p) => p.id === "p1")!;
    const vs = await db.select().from(s.variants).where(eq(s.variants.productId, "p1"));
    expect(p1.variantCount).toBe(vs.length);
    expect(p1.minPrice).toBe(Math.min(...vs.map((v) => v.price)));
    expect(p1.stock).toBe(vs.reduce((n, v) => n + v.stock, 0));

    const coupons = await listCoupons(db);
    const welcome = coupons.find((c) => c.coupon.code === "WELCOME10")!;
    const reds = await db.select().from(s.couponRedemptions).where(eq(s.couponRedemptions.couponId, welcome.coupon.id));
    expect(welcome.redemptions).toBe(reds.length);

    const customers = await listCustomers(db, { page: 1, pageSize: 100 });
    const c = customers.items.find((x) => x.id === "reviewer")!;
    const theirs = await db.select().from(s.orders).where(eq(s.orders.userId, "reviewer"));
    expect(c.orders).toBe(theirs.filter((o) => o.status !== "cancelled").length);
    expect(c.totalSpend).toBe(theirs.filter((o) => o.status !== "cancelled").reduce((n, o) => n + o.total - o.refunded, 0));

    const orders = await listOrders(db, { page: 1, pageSize: 100 });
    const o = orders.items.find((x) => x.id === theirs[0].id)!;
    const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, o.id));
    expect(o.itemCount).toBe(items.reduce((n, i) => n + i.qty, 0));
  });
});

describe("review filter and sensitive routes", () => {
  it("filters reviews by exact rating", async () => {
    const { listReviews } = await import("../admin/catalog-admin");
    const fives = await listReviews(db, { rating: 5, page: 1, pageSize: 200 });
    expect(fives.length).toBeGreaterThan(0);
    expect(fives.every((r) => r.review.rating === 5)).toBe(true);
  });

  it("money-changing writes need a fresh 2FA check", async () => {
    const { adminRoutes } = await import("../admin/routes");
    const sensitive = (m: string, p: string) => adminRoutes.find((r) => r.method === m && r.path === p)?.sensitive === true;
    for (const [m, p] of [
      ["POST", "coupons"],
      ["PUT", "coupons/:id"],
      ["DELETE", "coupons/:id"],
      ["POST", "shipping/zones/:id/rates"],
      ["PUT", "shipping/rates/:id"],
      ["PATCH", "tax"],
      ["POST", "tax/rates"],
      ["POST", "orders/:id/refund"],
      ["PUT", "payments/:id"],
    ])
      expect(sensitive(m, p), `${m} ${p}`).toBe(true);
    expect(sensitive("POST", "reviews/:id/status")).toBe(false);
    const exp = adminRoutes.find((r) => r.path === "reports/:kind/export");
    expect(exp?.method).toBe("GET");
  });
});

describe("admin password", () => {
  const meta = { ip: null, userAgent: "test" };
  it("starts as 'admin' only on a local setup; elsewhere only ADMIN_PASSWORD, else refused", () => {
    const local = { NODE_ENV: "development", DATABASE_URL: "postgresql://p:p@127.0.0.1:5433/db" } as unknown as NodeJS.ProcessEnv;
    expect(initialPassword(localReq(), local)).toBe("admin");
    expect(initialPassword(new Request("http://shop.example/", { headers: { host: "shop.example" } }), local)).toBeNull();
    expect(initialPassword(localReq(), { ...local, NODE_ENV: "production" })).toBeNull();
    expect(initialPassword(localReq(), { ...local, DATABASE_URL: "postgresql://u:p@ep-x.neon.tech/db" })).toBeNull();
    expect(initialPassword(null, { NODE_ENV: "production", ADMIN_PASSWORD: " s3cret-start " } as unknown as NodeJS.ProcessEnv)).toBe("s3cret-start");
  });

  it("first sign-in with the starting password must change it; then only the new one works", async () => {
    const saved = { NODE_ENV: process.env.NODE_ENV, DATABASE_URL: process.env.DATABASE_URL, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD };
    Object.assign(process.env, { NODE_ENV: "development", DATABASE_URL: "postgresql://p:p@127.0.0.1:5433/db", ADMIN_PASSWORD: "" });
    try {
      await db.delete(s.account).where(eq(s.account.id, "acc-pw"));
      await expect(adminPasswordLogin(db, "nope", localReq(), meta)).rejects.toMatchObject({ code: "bad_password" });
      const first = await adminPasswordLogin(db, "admin", localReq(), meta);
      expect(first.mustChange).toBe(true);
      const sess = { user: { id: first.user.id, email: first.user.email, role: "admin", blocked: false }, session: { id: first.sessionId, createdAt: new Date() } };
      await expect(checkAdmin(db, sess)).rejects.toMatchObject({ code: "password_change_required" });

      await expect(changeAdminPassword(db, first.user.id, first.sessionId, "admin", "short", localReq())).rejects.toMatchObject({ code: "weak_password" });
      await expect(changeAdminPassword(db, first.user.id, first.sessionId, "admin", "admin", localReq())).rejects.toMatchObject({ code: "weak_password" });
      await expect(changeAdminPassword(db, first.user.id, first.sessionId, "wrong", "a-good-password", localReq())).rejects.toMatchObject({ code: "bad_password" });
      await changeAdminPassword(db, first.user.id, first.sessionId, "admin", "a-good-password", localReq());
      await expect(checkAdmin(db, sess)).resolves.toBeTruthy();
      // Other admin sessions were signed out by the change.
      expect(await db.query.session.findFirst({ where: eq(s.session.id, "sess-1") })).toBeUndefined();

      await expect(adminPasswordLogin(db, "admin", localReq(), meta)).rejects.toMatchObject({ code: "bad_password" });
      const again = await adminPasswordLogin(db, "a-good-password", localReq(), meta);
      expect(again.mustChange).toBe(false);
      expect(again.expiresAt.getTime() - Date.now()).toBeGreaterThan(300 * 86400_000);
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it("an old 'authenticator required' setting doesn't block the first password change; after it, the code applies", async () => {
    const saved = { NODE_ENV: process.env.NODE_ENV, DATABASE_URL: process.env.DATABASE_URL, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD };
    Object.assign(process.env, { NODE_ENV: "development", DATABASE_URL: "postgresql://p:p@127.0.0.1:5433/db", ADMIN_PASSWORD: "" });
    try {
      await db.delete(s.account).where(eq(s.account.providerId, "admin-password"));
      await updateSetting(db, "security", { adminTotpRequired: true });
      const first = await adminPasswordLogin(db, "admin", localReq(), meta);
      const sess = { user: { id: first.user.id, email: first.user.email, role: "admin", blocked: false }, session: { id: first.sessionId, createdAt: new Date() } };
      // Every other page: choose a password first. The change itself: allowed, no code asked.
      await expect(checkAdmin(db, sess)).rejects.toMatchObject({ code: "password_change_required" });
      await expect(checkAdmin(db, sess, { allowPasswordChange: true })).resolves.toBeTruthy();
      await changeAdminPassword(db, first.user.id, first.sessionId, "admin", "another-good-one", localReq());
      // From now on the owner's authenticator setting applies as before.
      await expect(checkAdmin(db, sess)).rejects.toMatchObject({ code: "2fa_setup_required" });
      await expect(checkAdmin(db, sess, { allowWithoutTotp: true })).resolves.toBeTruthy();
    } finally {
      await updateSetting(db, "security", { adminTotpRequired: false });
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it("the local one-click button stops opening the admin once a password is chosen", async () => {
    const { createDevAdminSession } = await import("../auth/dev-login");
    const env = {
      NODE_ENV: "development",
      ALLOW_DEV_ADMIN_LOGIN: "1",
      DATABASE_URL: "postgresql://p:p@127.0.0.1:5433/db",
    };
    const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
    Object.assign(process.env, env);
    try {
      // A password was chosen in the previous test.
      const r = await createDevAdminSession(db, { ip: null, userAgent: null });
      const who = { user: { id: r.userId, email: r.email, role: "admin", blocked: false }, session: { id: r.sessionId, createdAt: new Date() } };
      await expect(checkAdmin(db, who, { allowPasswordChange: true, allowWithoutTotp: true })).rejects.toMatchObject({ code: "login_required" });
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it("with no stored password, a live site without ADMIN_PASSWORD refuses even 'admin'", async () => {
    const saved = process.env.NODE_ENV;
    Object.assign(process.env, { NODE_ENV: "production" });
    try {
      await db.delete(s.account).where(eq(s.account.providerId, "admin-password"));
      await expect(adminPasswordLogin(db, "admin", localReq(), meta)).rejects.toMatchObject({ code: "setup_needed" });
    } finally {
      Object.assign(process.env, { NODE_ENV: saved });
    }
  });
});
