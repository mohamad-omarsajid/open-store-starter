/**
 * End-to-end check of the real route handlers + Better Auth over the `pg` driver.
 * Needs a database prepared by `npm run setup`, e.g. `npm run db:local` then:
 *   ROUTES_DB_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable npx vitest run routes
 * Skipped when ROUTES_DB_URL is not set.
 */
import { beforeAll, describe, expect, it } from "vitest";

const DB_URL = process.env.ROUTES_DB_URL;
const ORIGIN = "http://localhost:3000";

describe.skipIf(!DB_URL)("route handlers (integration)", () => {
  let cookie = "";
  const email = `buyer-${Date.now()}@example.com`;

  beforeAll(() => {
    process.env.DATABASE_URL = DB_URL;
    process.env.DATABASE_POOL_MAX = "1";
    process.env.BETTER_AUTH_SECRET = "integration-secret-integration-secret-123";
    process.env.BETTER_AUTH_URL = ORIGIN;
    process.env.APP_URL = ORIGIN;
    process.env.ADMIN_EMAIL = "owner@example.com";
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_dummy";
  });

  const req = (path: string, init: RequestInit & { json?: unknown } = {}) => {
    const headers = new Headers(init.headers);
    headers.set("origin", ORIGIN);
    if (cookie) headers.set("cookie", cookie);
    if (init.json !== undefined) headers.set("content-type", "application/json");
    return new Request(`${ORIGIN}${path}`, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
  };

  async function auth(path: string, json: unknown, withCookie = false) {
    const { POST } = await import("@/app/api/auth/[...all]/route");
    const saved = cookie;
    if (!withCookie) cookie = "";
    const res = await POST(req(`/api/auth${path}`, { method: "POST", json }));
    cookie = saved;
    return res;
  }

  it("customer sign-up creates a 'customer' and a session cookie", async () => {
    const res = await auth("/sign-up/email", { name: "Ada Buyer", email, password: "correct-horse-battery" });
    expect(res.status).toBe(200);
    cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect(cookie).toContain("store.session_token");
    const { GET } = await import("@/app/api/me/route");
    const me = await (await GET(req("/api/me"), undefined)).json();
    expect(me.user).toMatchObject({ email, isAdmin: false });
    const { getDb } = await import("@/db");
    const { rows } = await import("@/db/types");
    const { sql } = await import("drizzle-orm");
    const [u] = rows<{ role: string }>(await getDb().execute(sql`select role from "user" where email = ${email}`));
    expect(u.role).toBe("customer");
  });

  it("ADMIN_EMAIL can't sign up or sign in with a password", async () => {
    const up = await auth("/sign-up/email", { name: "X", email: "OWNER@example.com", password: "correct-horse-battery" });
    expect(up.status).toBe(400);
    const inn = await auth("/sign-in/email", { email: "owner@example.com", password: "whatever-password" });
    expect(inn.status).toBe(401);
  });

  it("locks an email after 5 wrong passwords", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await auth("/sign-in/email", { email, password: `wrong-password-${i}` });
      expect(r.status).toBe(401);
    }
    const locked = await auth("/sign-in/email", { email, password: "correct-horse-battery" });
    expect(locked.status).toBe(429);
  });

  it("cart -> quote -> COD checkout -> my orders -> public tracking", async () => {
    const { getDb } = await import("@/db");
    const { rows } = await import("@/db/types");
    const { sql } = await import("drizzle-orm");
    const [v] = rows<{ id: string }>(await getDb().execute(sql`select id from variants where stock >= 3 and price < 5000 order by id limit 1`));

    const cart = await import("@/app/api/cart/route");
    expect((await cart.PUT(req("/api/cart", { method: "PUT", json: { lines: [{ variantId: v.id, qty: 2 }] } }), undefined)).status).toBe(200);

    const quoteRoute = await import("@/app/api/checkout/quote/route");
    const quote = await (await quoteRoute.POST(req("/api/checkout/quote", { method: "POST", json: { address: { country: "GB" } } }), undefined)).json();
    expect(quote.lines[0].qty).toBe(2);
    expect(quote.paymentOptions.map((p: { id: string }) => p.id)).toContain("cod");

    const checkout = await import("@/app/api/checkout/route");
    const res = await checkout.POST(
      req("/api/checkout", {
        method: "POST",
        json: {
          address: { name: "Ada Buyer", line1: "1 High St", city: "London", postcode: "N1 1AA", country: "GB" },
          shippingRateId: quote.shippingRateId,
          paymentMethod: "cod",
          idempotencyKey: `int-${Date.now()}-abcdefgh`,
          expectedTotal: quote.total,
        },
      }),
      undefined,
    );
    const placed = await res.json();
    expect(res.status).toBe(200);
    expect(placed.next.type).toBe("none");
    expect(placed.next.url).toContain(`/checkout/complete?order=${placed.order.number}`);

    const orders = await import("@/app/api/orders/route");
    const mine = await (await orders.GET(req("/api/orders"), undefined)).json();
    expect(mine.orders[0].number).toBe(placed.order.number);

    const one = await import("@/app/api/orders/[number]/route");
    const detail = await (await one.GET(req(`/api/orders/${placed.order.number}`), { params: Promise.resolve({ number: placed.order.number }) })).json();
    expect(detail.order.steps[0]).toMatchObject({ status: "placed" });

    const track = await import("@/app/api/track/route");
    const saved = cookie;
    cookie = "";
    const ok = await track.POST(req("/api/track", { method: "POST", json: { number: placed.order.number, email } }), undefined);
    expect(ok.status).toBe(200);
    const wrong = await track.POST(req("/api/track", { method: "POST", json: { number: placed.order.number, email: "x@example.com" } }), undefined);
    expect(wrong.status).toBe(404);
    cookie = saved;
  });

  it("guards: CSRF, webhooks signature, admin API for customers", async () => {
    const { proxy } = await import("@/proxy");
    const { NextRequest } = await import("next/server");
    const foreign = new NextRequest(`${ORIGIN}/api/cart`, { method: "PUT", headers: { origin: "https://evil.example", host: "localhost:3000" } });
    expect((await proxy(foreign)).status).toBe(403);
    const same = new NextRequest(`${ORIGIN}/api/cart`, { method: "PUT", headers: { origin: ORIGIN, host: "localhost:3000" } });
    expect((await proxy(same)).status).toBe(200);
    expect((await proxy(same)).headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    const hook = new NextRequest(`${ORIGIN}/api/webhooks/stripe`, { method: "POST", headers: { host: "localhost:3000" } });
    expect((await proxy(hook)).status).toBe(200);

    const { getDb } = await import("@/db");
    const { saveProviderSettings } = await import("@/server/payments/config");
    await saveProviderSettings(getDb(), "stripe", { enabled: true });
    const webhook = await import("@/app/api/webhooks/[provider]/route");
    const bad = await webhook.POST(
      new Request(`${ORIGIN}/api/webhooks/stripe`, { method: "POST", body: "{}", headers: { "stripe-signature": "t=1,v1=bad" } }),
      { params: Promise.resolve({ provider: "stripe" }) },
    );
    expect(bad.status).toBe(400);
    await saveProviderSettings(getDb(), "stripe", { enabled: false });

    const admin = await import("@/app/api/admin/[...path]/route");
    const denied = await admin.GET(req("/api/admin/dashboard"), { params: Promise.resolve({ path: ["dashboard"] }) });
    expect(denied.status).toBe(403);
    expect((await denied.json()).error.code).toBe("not_admin");
    cookie = "";
    const guest = await admin.GET(req("/api/admin/nope"), { params: Promise.resolve({ path: ["nope"] }) });
    expect(guest.status).toBe(401);
  });

  it("admin 'visits' query runs on real Postgres", async () => {
    const { adminRoutes } = await import("@/server/admin/routes");
    const { getDb } = await import("@/db");
    const route = adminRoutes.find((r) => r.path === "visits")!;
    const out = (await route.handler({ db: getDb(), query: new URLSearchParams("days=7") } as never)) as unknown[];
    expect(out).toHaveLength(7);
  });

  /** Same rows a Google sign-in + 2FA setup creates (see scripts/e2e-admin-session.ts). */
  async function adminCookie() {
    const { createHmac, randomBytes, randomUUID } = await import("node:crypto");
    const { getDb } = await import("@/db");
    const { rows } = await import("@/db/types");
    const { sql } = await import("drizzle-orm");
    const { encrypt } = await import("@/server/security/crypto");
    const db = getDb();
    const [u] = rows<{ id: string }>(await db.execute(sql`select id from "user" where email = ${"owner@example.com"}`));
    await db.execute(
      sql`insert into account (id, account_id, provider_id, user_id) values (${randomUUID()}, ${"g-" + u.id}, 'google', ${u.id}) on conflict do nothing`,
    );
    const token = randomBytes(24).toString("base64url");
    const sid = randomUUID();
    await db.execute(sql`insert into session (id, token, user_id, expires_at) values (${sid}, ${token}, ${u.id}, now() + interval '1 hour')`);
    await db.execute(
      sql`insert into admin_totp (user_id, secret_enc, enabled) values (${u.id}, ${encrypt("JBSWY3DPEHPK3PXP")}, true) on conflict (user_id) do update set enabled = true`,
    );
    await db.execute(sql`insert into admin_step_up (session_id, verified_at) values (${sid}, now())`);
    const sig = createHmac("sha256", process.env.BETTER_AUTH_SECRET!).update(token).digest("base64");
    return `store.session_token=${encodeURIComponent(`${token}.${sig}`)}`;
  }

  it("admin: site save + validation, local image upload served at /uploads", async () => {
    cookie = await adminCookie();
    const admin = await import("@/app/api/admin/[...path]/route");
    const call = (method: string, path: string, body?: unknown) =>
      (admin as unknown as Record<string, (r: Request, c: unknown) => Promise<Response>>)[method](req(`/api/admin/${path}`, { method, json: body }), {
        params: Promise.resolve({ path: path.split("/") }),
      });
    const site = await (await call("GET", "site")).json();
    expect(site.brand.name).toBeTruthy();
    const saved = await call("PUT", "site", { ...site, brand: { ...site.brand, name: "Thread" } });
    expect(saved.status).toBe(200);
    expect((await (await call("GET", "settings")).json()).store.name).toBe("Thread");
    const bad = await call("PUT", "site", { ...site, navigation: { header: [{ label: "x", href: "javascript:alert(1)" }], menuExtras: [] } });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe("invalid_input");

    // 1x1 PNG
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64"));
    const form = new FormData();
    form.set("file", new Blob([png], { type: "image/png" }), "a.png");
    const h = new Headers({ origin: ORIGIN, cookie });
    const up = await admin.POST(new Request(`${ORIGIN}/api/admin/uploads`, { method: "POST", headers: h, body: form }), {
      params: Promise.resolve({ path: ["uploads"] }),
    });
    const img = await up.json();
    expect(up.status).toBe(200);
    expect(img).toMatchObject({ width: 1, height: 1 });
    expect(img.url).toMatch(/^\/uploads\/[a-f0-9]{32}\.png$/);
    const files = await import("@/app/api/files/[name]/route");
    const served = await files.GET(new Request(`${ORIGIN}/api/files/x`), { params: Promise.resolve({ name: img.url.split("/").pop() }) });
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");
    const svgForm = new FormData();
    svgForm.set("file", new Blob(["<svg onload=alert(1)>"], { type: "image/png" }), "x.png");
    const svg = await admin.POST(new Request(`${ORIGIN}/api/admin/uploads`, { method: "POST", headers: h, body: svgForm }), {
      params: Promise.resolve({ path: ["uploads"] }),
    });
    expect(svg.status).toBe(415);
    const { rm } = await import("node:fs/promises");
    const { uploadDir } = await import("@/server/uploads/images");
    await rm(`${uploadDir()}/${img.url.split("/").pop()}`, { force: true });
  });

  it("maintenance: shoppers get 503, the admin and /api keep working", async () => {
    const { getDb } = await import("@/db");
    const { updateSetting } = await import("@/server/settings");
    await updateSetting(getDb(), "maintenance", { enabled: true, message: "Back soon" });
    const { proxy } = await import("@/proxy");
    const { NextRequest } = await import("next/server");
    const page = (c?: string) => new NextRequest(`${ORIGIN}/shop`, { headers: { host: "localhost:3000", ...(c ? { cookie: c } : {}) } });
    const shopper = await proxy(page());
    expect(shopper.status).toBe(503);
    expect(shopper.headers.get("x-middleware-rewrite")).toContain("/maintenance");
    const asAdmin = await proxy(page(await adminCookie()));
    expect(asAdmin.status).toBe(200);
    const api = await proxy(new NextRequest(`${ORIGIN}/api/search?q=x`, { headers: { host: "localhost:3000" } }));
    expect(api.status).toBe(200);
    const adminPage = await proxy(new NextRequest(`${ORIGIN}/admin`, { headers: { host: "localhost:3000" } }));
    expect(adminPage.status).toBe(200);
    await updateSetting(getDb(), "maintenance", { enabled: false });
  });

  it("a customer can delete their account: personal data gone, order totals kept", async () => {
    const mail = `del-${Date.now()}@example.com`;
    const signup = await auth("/sign-up/email", { name: "Del Me", email: mail, password: "correct-horse-battery" });
    cookie = signup.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const { getDb } = await import("@/db");
    const { rows } = await import("@/db/types");
    const { sql } = await import("drizzle-orm");
    const db = getDb();
    const [v] = rows<{ id: string }>(await db.execute(sql`select id from variants where stock >= 3 order by stock desc limit 1`));
    const cart = await import("@/app/api/cart/route");
    await cart.PUT(req("/api/cart", { method: "PUT", json: { lines: [{ variantId: v.id, qty: 1 }] } }), undefined);
    const addresses = await import("@/app/api/addresses/route");
    await addresses.POST(
      req("/api/addresses", { method: "POST", json: { name: "Del Me", line1: "1 St", city: "York", postcode: "YO1", country: "GB" } }),
      undefined,
    );
    const q = await (
      await (
        await import("@/app/api/checkout/quote/route")
      ).POST(req("/api/checkout/quote", { method: "POST", json: { address: { country: "GB" } } }), undefined)
    ).json();
    const placed = await (
      await (
        await import("@/app/api/checkout/route")
      ).POST(
        req("/api/checkout", {
          method: "POST",
          json: {
            addressId: undefined,
            address: { name: "Del Me", line1: "1 St", city: "York", postcode: "YO1", country: "GB" },
            shippingRateId: q.shippingRateId,
            paymentMethod: "cod",
            idempotencyKey: `del-${Date.now()}-abcdefgh`,
          },
        }),
        undefined,
      )
    ).json();
    const [u] = rows<{ id: string }>(await db.execute(sql`select id from "user" where email = ${mail}`));

    const { POST } = await import("@/app/api/auth/[...all]/route");
    const res = await POST(req("/api/auth/delete-user", { method: "POST", json: {} }));
    expect(res.status).toBe(200);
    const left = rows<{ n: number }>(
      await db.execute(sql`
      select (select count(*) from "user" where id = ${u.id})::int + (select count(*) from addresses where user_id = ${u.id})::int
        + (select count(*) from session where user_id = ${u.id})::int + (select count(*) from carts where user_id = ${u.id})::int as n`),
    );
    expect(left[0].n).toBe(0);
    const [o] = rows<{ email: string; user_id: string | null; total: number; name: string }>(
      await db.execute(sql`select email, user_id, total, shipping_address->>'name' as name from orders where number = ${placed.order.number}`),
    );
    expect(o).toMatchObject({ email: "deleted@invalid", user_id: null, name: "Deleted customer" });
    expect(o.total).toBe(placed.order.total);
    cookie = "";
  });

  it("guest cart cookie and visit counting only with analytics consent", async () => {
    const { getDb } = await import("@/db");
    const { rows } = await import("@/db/types");
    const { sql } = await import("drizzle-orm");
    const db = getDb();
    const [v] = rows<{ id: string }>(await db.execute(sql`select id from variants where stock > 0 limit 1`));
    const quote = await import("@/app/api/cart/quote/route");
    const call = (c: string) =>
      quote.POST(
        new Request(`${ORIGIN}/api/cart/quote`, {
          method: "POST",
          headers: { origin: ORIGIN, cookie: c, "content-type": "application/json" },
          body: JSON.stringify({ lines: [{ variantId: v.id, qty: 1 }] }),
        }),
        undefined,
      );
    const count = async () => rows<{ n: number }>(await db.execute(sql`select count(*)::int n from guest_carts`))[0].n;

    const before = await count();
    const none = await call("");
    expect(none.headers.getSetCookie().join()).not.toContain("store_cid=");
    expect(await count()).toBe(before);

    const yes = await call("store_consent=analytics");
    const cid = yes.headers
      .getSetCookie()
      .find((c) => c.startsWith("store_cid="))!
      .split(";")[0]
      .split("=")[1];
    expect(cid).toMatch(/^[A-Za-z0-9_-]{20,40}$/);
    expect(await count()).toBe(before + 1);

    const withdrawn = await call(`store_consent=necessary; store_cid=${cid}`);
    expect(withdrawn.headers.getSetCookie().join()).toContain("store_cid=; Path=/; Max-Age=0");
    expect(await count()).toBe(before);

    const visit = await import("@/app/api/visit/route");
    const visits = async () => rows<{ n: number }>(await db.execute(sql`select count(*)::int n from site_visits`))[0].n;
    const v0 = await visits();
    await visit.POST(new Request(`${ORIGIN}/api/visit`, { method: "POST", headers: { origin: ORIGIN, "user-agent": "Mozilla/5.0 test" } }), undefined);
    expect(await visits()).toBe(v0);
    await visit.POST(
      new Request(`${ORIGIN}/api/visit`, { method: "POST", headers: { origin: ORIGIN, "user-agent": "Mozilla/5.0 test", cookie: "store_consent=analytics" } }),
      undefined,
    );
    expect(await visits()).toBe(v0 + 1);
  });
});
