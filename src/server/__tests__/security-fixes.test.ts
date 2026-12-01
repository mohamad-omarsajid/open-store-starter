import { describe, expect, it } from "vitest";
import { safeNext } from "@/components/safe-next";
import { pickClientIp } from "../client-ip";
import { devAdminLoginEnabled, isLoopbackRequest } from "../auth/dev-login";
import { isSafeImage } from "../site-schema";
import { imageInput, productPatch } from "../admin/products";

describe("safeNext: ?next= stays on this site", () => {
  it.each(["/account", "/checkout?step=2", "/product/tee#reviews"])("keeps %s", (v) => expect(safeNext(v)).toBe(v));
  it.each(["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "https://evil.example", "evil.example", "/%09/x\\y", ""])(
    "refuses %j",
    (v) => expect(safeNext(v)).toBe("/account"),
  );
});

describe("pickClientIp: a faked X-Forwarded-For start is ignored", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it("uses the entry our proxy appended (right-most)", () => {
    expect(pickClientIp(h({ "x-forwarded-for": "1.1.1.1, 2.2.2.2, 203.0.113.9" }), {})).toBe("203.0.113.9");
  });
  it("counts TRUSTED_PROXY_HOPS from the right", () => {
    expect(pickClientIp(h({ "x-forwarded-for": "1.1.1.1, 203.0.113.9, 10.0.0.2" }), { TRUSTED_PROXY_HOPS: "2" })).toBe("203.0.113.9");
  });
  it("prefers the host's own header when set", () => {
    expect(pickClientIp(h({ "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": "198.51.100.7" }), { CLIENT_IP_HEADER: "cf-connecting-ip" })).toBe("198.51.100.7");
  });
  it("falls back to x-real-ip, then unknown", () => {
    expect(pickClientIp(h({ "x-real-ip": "198.51.100.8" }), {})).toBe("198.51.100.8");
    expect(pickClientIp(h({}), {})).toBe("unknown");
  });
});

describe("dev admin sign-in: this machine only", () => {
  const req = (host: string, fwd?: string) => new Request("http://localhost/api/dev/admin-login", { method: "POST", headers: { host, ...(fwd ? { "x-forwarded-host": fwd } : {}) } });
  it.each(["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "localhost"])("allows %s", (host) => expect(isLoopbackRequest(req(host))).toBe(true));
  it.each(["192.168.1.50:3000", "store.example.com", "localhost.evil.example", "127.0.0.1.nip.io"])("refuses %s", (host) => expect(isLoopbackRequest(req(host))).toBe(false));
  it("refuses a forwarded public host", () => expect(isLoopbackRequest(req("localhost:3000", "store.example.com"))).toBe(false));

  const env = { NODE_ENV: "development", ALLOW_DEV_ADMIN_LOGIN: "1", ADMIN_EMAIL: "a@example.com", BETTER_AUTH_SECRET: "x".repeat(32) } as NodeJS.ProcessEnv;
  it("is on for a local database", () => expect(devAdminLoginEnabled({ ...env, DATABASE_URL: "postgresql://u:p@127.0.0.1:5433/db" })).toBe(true));
  it("is off when ?host= points elsewhere", () => {
    expect(devAdminLoginEnabled({ ...env, DATABASE_URL: "postgresql://u:p@localhost/db?host=db.example.com" })).toBe(false);
    expect(devAdminLoginEnabled({ ...env, DATABASE_URL: "postgresql://u:p@localhost/db?hostaddr=203.0.113.1" })).toBe(false);
  });
  it("is off in production", () => expect(devAdminLoginEnabled({ ...env, NODE_ENV: "production", DATABASE_URL: "postgresql://u:p@127.0.0.1/db" })).toBe(false));
});

describe("image links and product colours", () => {
  it.each(["https://images.unsplash.com/photo-1?w=800&q=60", "/uploads/" + "a".repeat(32) + ".jpg"])("accepts %s", (v) => expect(isSafeImage(v)).toBe(true));
  it.each(["javascript:alert(1)", "data:image/png;base64,AAAA", "http://x.example/a.jpg", 'https://a.example/x");background:red;x:("', "https://a.example/x'y", "https://a.example/<b>"])(
    "refuses %s",
    (v) => expect(isSafeImage(v)).toBe(false),
  );
  it("product image rows use the same rule", () => {
    expect(() => imageInput.parse({ url: "javascript:alert(1)", alt: "x" })).toThrow();
    expect(imageInput.parse({ url: "https://images.unsplash.com/photo-1", alt: "x" }).url).toBe("https://images.unsplash.com/photo-1");
  });
  it("product art colours must be hex", () => {
    const art = { kind: "box", color: "#fff", accent: "#000000", panel: "#EEEEEE" };
    expect(() => productPatch.parse({ art })).not.toThrow();
    expect(() => productPatch.parse({ art: { ...art, color: "url(//x.example/a)" } })).toThrow();
  });
});
