import { describe, expect, it } from "vitest";
import { reviewInputSchema } from "../reviews/service";
import { hasAnalyticsConsent } from "../http";

const req = (cookie?: string) => new Request("http://x/", { headers: cookie ? { cookie } : {} });

describe("review photo URLs (schema)", () => {
  const base = { productId: "p1", rating: 5, body: "Great" };
  it("accepts local uploads and https, refuses other schemes", () => {
    expect(reviewInputSchema.safeParse({ ...base, photos: ["/uploads/" + "a".repeat(32) + ".webp"] }).success).toBe(true);
    expect(reviewInputSchema.safeParse({ ...base, photos: ["https://res.cloudinary.com/demo/r.jpg"] }).success).toBe(true);
    for (const bad of ["javascript:alert(1)", "data:image/png;base64,x", "/etc/passwd", "http://x.example/a.jpg"]) {
      expect(reviewInputSchema.safeParse({ ...base, photos: [bad] }).success, bad).toBe(false);
    }
  });
});

describe("analytics consent cookie", () => {
  it("is on only when store_consent lists analytics", () => {
    expect(hasAnalyticsConsent(req())).toBe(false);
    expect(hasAnalyticsConsent(req("store_consent=necessary"))).toBe(false);
    expect(hasAnalyticsConsent(req("store_consent=analytics"))).toBe(true);
    expect(hasAnalyticsConsent(req("a=1; store_consent=necessary%2Canalytics; b=2"))).toBe(true);
    expect(hasAnalyticsConsent(req("store_consent=analyticsX"))).toBe(false);
  });
});
