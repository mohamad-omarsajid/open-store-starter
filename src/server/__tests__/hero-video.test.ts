import { describe, expect, it } from "vitest";
import { withSiteDefaults } from "@/config/site";
import { isSafeImage, isSafeVideo } from "../site-schema";

describe("hero slide videos", () => {
  it("accepts https links and the store's own .mp4/.webm files", () => {
    expect(isSafeVideo("https://cdn.example.com/loop.mp4")).toBe(true);
    expect(isSafeVideo("/demo/hero/loop.mp4")).toBe(true);
    expect(isSafeVideo("/uploads/abc.webm")).toBe(true);
  });

  it("refuses other schemes, paths and injection characters", () => {
    for (const bad of ["http://x.com/a.mp4", "javascript:alert(1)", "/demo/../.env.mp4", "/demo/a.mov", "/etc/passwd", "https://x.com/a.mp4\" onerror=x", "//evil.com/a.mp4", "data:video/mp4;base64,AA"])
      expect(isSafeVideo(bad), bad).toBe(false);
  });

  it("accepts the bundled hero posters as images", () => {
    expect(isSafeImage("/demo/hero/photo.webp")).toBe(true);
    expect(isSafeImage("/demo/../secret.webp")).toBe(false);
  });

  it("gives slides saved before videos existed an empty video", () => {
    const old = { id: "a", image: "https://x.com/a.jpg", imagePhone: null, alt: "a", title: "", subtitle: "", ctaLabel: "", ctaHref: "", focus: "50% 50%", focusPhone: "50% 50%", textColor: "light" as const };
    const c = withSiteDefaults({ hero: { slides: [old] } } as never);
    expect(c.hero.slides[0].video).toBe("");
  });
});
