import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import { siteDefaults } from "@/config/site";
import { isSafeHref, isSafeImage, siteSchema, siteSettingSchema } from "../site-schema";
import { getSetting, updateSetting } from "../settings";
import { checkImage, imageSize } from "../uploads/images";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

const clone = () => structuredClone(siteDefaults);

describe("site config validation", () => {
  it("accepts the defaults and fills missing parts from them", () => {
    expect(siteSchema.parse(siteDefaults)).toEqual(siteDefaults);
    const partial = siteSettingSchema.parse({ brand: { ...siteDefaults.brand, name: "Loom" } });
    expect(partial.brand.name).toBe("Loom");
    expect(partial.theme).toEqual(siteDefaults.theme);
    expect(siteSettingSchema.parse(undefined)).toEqual(siteDefaults);
  });

  it("only allows safe links and images", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "data:text/html,x",
      "//evil.example",
      "/\\evil",
      "http://plain.example",
      "vbscript:x",
      " /shop",
      "mailto:",
    ]) {
      expect(isSafeHref(bad), bad).toBe(false);
    }
    for (const good of ["/shop?cat=denim", "https://instagram.com/x", "mailto:help@example.com", "/"]) expect(isSafeHref(good), good).toBe(true);
    expect(isSafeImage("https://res.cloudinary.com/x/a.jpg")).toBe(true);
    expect(isSafeImage("/uploads/abc.png")).toBe(true);
    expect(isSafeImage("data:image/png;base64,xx")).toBe(false);
    expect(isSafeImage("/etc/passwd")).toBe(false);
    expect(isSafeImage("http://x.example/a.jpg")).toBe(false);
  });

  it("rejects bad colours, fonts, section types, unsafe hrefs and too many items", () => {
    const bad = (mutate: (s: ReturnType<typeof clone>) => void) => {
      const s = clone();
      mutate(s);
      return siteSchema.safeParse(s).success;
    };
    expect(bad((s) => (s.theme.ink = "red"))).toBe(false);
    expect(bad((s) => ((s.theme as { headingFont: string }).headingFont = "comic-sans"))).toBe(false);
    expect(bad((s) => ((s.homepage[0] as { type: string }).type = "iframe"))).toBe(false);
    expect(bad((s) => (s.navigation.header[0].href = "javascript:alert(1)"))).toBe(false);
    expect(bad((s) => (s.footer.columns[0].links[0].href = "data:text/html,hi"))).toBe(false);
    expect(bad((s) => (s.hero.slides[0].image = "javascript:alert(1)"))).toBe(false);
    expect(bad((s) => (s.hero.slides = Array.from({ length: 9 }, (_, i) => ({ ...s.hero.slides[0], id: `s${i}` }))))).toBe(false);
    expect(bad((s) => (s.announcement.messages = Array.from({ length: 11 }, () => "x")))).toBe(false);
    expect(bad((s) => (s.homepage = [s.homepage[0], s.homepage[0]]))).toBe(false); // duplicate ids
    expect(bad((s) => (s.brand.name = ""))).toBe(false);
    expect(bad((s) => (s.homepage[1].ctaHref = ""))).toBe(true); // empty CTA is fine
  });
});

describe("site setting storage", () => {
  it("saves, reads back, and keeps the store name in sync both ways", async () => {
    const s = clone();
    s.brand.name = "Loom & Co";
    s.theme.ink = "#222222";
    await updateSetting(db, "site", s);
    expect((await getSetting(db, "site")).theme.ink).toBe("#222222");
    expect((await getSetting(db, "store")).name).toBe("Loom & Co");
    await updateSetting(db, "store", { name: "Thread" });
    expect((await getSetting(db, "site")).brand.name).toBe("Thread");
    await expect(updateSetting(db, "site", { ...s, theme: { ...s.theme, ink: "nope" } })).rejects.toThrow();
  });
});

describe("image checks", () => {
  it("reads sizes from headers and refuses SVG", () => {
    const png = new Uint8Array(32);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 640);
    new DataView(png.buffer).setUint32(20, 480);
    expect(checkImage(png, 1024).type).toBe("image/png");
    expect(imageSize(png, "image/png")).toEqual({ width: 640, height: 480 });
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(() => checkImage(svg, 1024)).toThrow(/Only JPEG, PNG, WebP or AVIF/);
    expect(() => checkImage(png, 8)).toThrow(/under/);
  });
});

describe("renaming the store", () => {
  it("updates a typed-in old name in the home title, whole words only", async () => {
    const { renameInSeo } = await import("../settings");
    const s = structuredClone(siteDefaults);
    s.seo.homeTitle = "Kiosk: clothing. Kiosks and Kiosk.";
    expect(renameInSeo(s, "Kiosk", "North (wind)").seo.homeTitle).toBe("North (wind): clothing. Kiosks and North (wind).");
    expect(renameInSeo(s, "a.b", "x").seo.homeTitle).toBe(s.seo.homeTitle); // regex characters are literal
  });

  it("applies on save, from the site or from the store settings", async () => {
    const s = clone();
    s.brand.name = "Alpha";
    s.seo.homeTitle = "Alpha: everyday clothing";
    await updateSetting(db, "site", s);
    await updateSetting(db, "site", { ...(await getSetting(db, "site")), brand: { ...s.brand, name: "Beta" } });
    expect((await getSetting(db, "site")).seo.homeTitle).toBe("Beta: everyday clothing");
    await updateSetting(db, "store", { name: "Gamma" });
    expect((await getSetting(db, "site")).seo.homeTitle).toBe("Gamma: everyday clothing");
  });
});

describe("SEO settings", () => {
  it("accepts the new shape; old saves with titleTemplate still parse (key dropped)", () => {
    const s = clone();
    s.seo = { homeTitle: "", appendStoreName: false, description: "d", keywords: "jeans, jackets, knitwear", shareImage: null };
    expect(siteSchema.parse(s).seo.keywords).toBe("jeans, jackets, knitwear");
    const old = siteSettingSchema.parse({ ...clone(), seo: { titleTemplate: "{page} | Kiosk", homeTitle: "Kiosk", description: "x", shareImage: null } });
    expect(old.seo).toEqual({ homeTitle: "Kiosk", appendStoreName: siteDefaults.seo.appendStoreName, description: "x", keywords: "", shareImage: null });
    expect(siteSchema.safeParse({ ...clone(), seo: { ...siteDefaults.seo, keywords: "x".repeat(301) } }).success).toBe(false);
  });
});

describe("intro (opening animation) and new copy fields", () => {
  const bad = (mutate: (s: ReturnType<typeof clone>) => void) => {
    const s = clone();
    mutate(s);
    return siteSchema.safeParse(s).success;
  };
  it("validates style, content, colours, duration, showOn and lengths", () => {
    expect(bad(() => {})).toBe(true);
    // Unknown or retired styles (draw, curtain…) fall back to water instead of failing the save.
    const old = clone();
    (old.intro as { style: string }).style = "curtain";
    expect(siteSchema.parse(old).intro.style).toBe("water");
    expect(bad((s) => ((s.intro as { content: string }).content = "both"))).toBe(true);
    expect(bad((s) => ((s.brand as { logoMode: string }).logoMode = "both"))).toBe(true);
    expect(bad((s) => ((s.brand as { logoMode: string }).logoMode = "video"))).toBe(false);
    expect(bad((s) => ((s.intro as { content: string }).content = "video"))).toBe(false);
    expect(bad((s) => (s.intro.background = "white"))).toBe(false);
    expect(bad((s) => (s.intro.durationSeconds = 1))).toBe(false);
    expect(bad((s) => (s.intro.durationSeconds = 5.5))).toBe(false);
    expect(bad((s) => ((s.intro as { showOn: string }).showOn = "never"))).toBe(false);
    expect(bad((s) => (s.intro.text = "x".repeat(41)))).toBe(false);
    expect(bad((s) => (s.intro.logoUrl = "javascript:alert(1)"))).toBe(false);
    expect(bad((s) => (s.intro.logoUrl = "/uploads/" + "a".repeat(32) + ".png"))).toBe(true);
    expect(bad((s) => (s.copy.addToBag = "x".repeat(31)))).toBe(false);
    expect(bad((s) => (s.copy.searchPlaceholder = "x".repeat(81)))).toBe(false);
  });
  it("older saves without intro or the new copy keys get the defaults", () => {
    const { intro: _intro, ...old } = clone();
    void _intro;
    const parsed = siteSettingSchema.parse({ ...old, copy: { deliveryNote: "x", returnsNote: "y", emptyBag: "z" } });
    expect(parsed.intro).toEqual(siteDefaults.intro);
    expect(parsed.copy).toMatchObject({ deliveryNote: "x", addToBag: siteDefaults.copy.addToBag });
  });
});

describe("dark mode settings", () => {
  it("is on by default, and older saves without dark colours get the defaults", () => {
    expect(siteDefaults.theme.allowDarkMode).toBe(true);
    const old = { ...siteDefaults.theme } as Partial<typeof siteDefaults.theme>;
    delete old.allowDarkMode;
    delete old.dark;
    const parsed = siteSettingSchema.parse({ theme: old });
    expect(parsed.theme.allowDarkMode).toBe(true);
    expect(parsed.theme.dark).toEqual(siteDefaults.theme.dark);
    // A partial dark palette keeps what was saved and fills the rest.
    const partial = siteSettingSchema.parse({ theme: { ...siteDefaults.theme, dark: { background: "#000000" } } });
    expect(partial.theme.dark.background).toBe("#000000");
    expect(partial.theme.dark.ink).toBe(siteDefaults.theme.dark.ink);
  });

  it("refuses a dark colour that isn't a hex colour", () => {
    const bad = siteSchema.safeParse({ ...siteDefaults, theme: { ...siteDefaults.theme, dark: { ...siteDefaults.theme.dark, ink: "red;}" } } });
    expect(bad.success).toBe(false);
  });
});
