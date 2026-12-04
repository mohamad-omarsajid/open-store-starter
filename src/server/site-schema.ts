/**
 * Validation for the `site` setting (everything the admin Appearance editor changes).
 * Must accept exactly SiteConfig from src/config/site.ts: the type checks at the
 * bottom fail the build if the two drift apart.
 */
import { z } from "zod";
import { fontChoices, introStyles, sectionTypes, siteDefaults, withSiteDefaults, type SiteConfig } from "@/config/site";

const text = (max: number) => z.string().trim().max(max);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #1a2b3c");
const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, "Letters, numbers, - and _ only");

/** Links: a site path (/shop?x=1), https:, or mailto:. Never javascript:, data:, or //host. */
export function isSafeHref(v: string) {
  if (/[\s\u0000-\u001f]/.test(v)) return false;
  if (v.startsWith("/")) return !v.startsWith("//") && !v.startsWith("/\\");
  return /^https:\/\/[^/\s]+/i.test(v) || /^mailto:[^\s]+@[^\s]+$/i.test(v);
}
const href = z.string().trim().max(500).refine(isSafeHref, "Use a path like /shop, an https:// link or mailto:");

/** Images: https:// or our own /uploads/... files. */
export function isSafeImage(v: string) {
  return /^https:\/\/[^/\s"'()\\;<>]+\/[^\s"'()\\;<>]*$/i.test(v) || /^\/uploads\/[A-Za-z0-9._-]+$/.test(v) || /^\/demo\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\.(webp|jpg|jpeg|png|avif)$/.test(v);
}
const image = z.string().trim().max(600).refine(isSafeImage, "Use an https:// image or an uploaded file");

/** Hero videos: an https:// .mp4/.webm link, or one of the store's own files (/demo/..., /uploads/...). */
export function isSafeVideo(v: string) {
  if (/[\s"'()\\;<>]/.test(v)) return false;
  return /^https:\/\/[^/]+\/\S+$/i.test(v) || /^\/(demo|uploads)\/[A-Za-z0-9._/-]+\.(mp4|webm)$/.test(v) && !v.includes("..");
}
const video = z.string().trim().max(600).refine((v) => v === "" || isSafeVideo(v), "Use an https:// .mp4 or .webm link");
const focus = z.string().regex(/^\d{1,3}% \d{1,3}%$/, 'Use "x% y%", e.g. "50% 30%"');

const introIds = introStyles.map((s) => s.id) as [SiteConfig["intro"]["style"], ...SiteConfig["intro"]["style"][]];
const fontIds = fontChoices.map((f) => f.id) as [SiteConfig["theme"]["headingFont"], ...SiteConfig["theme"]["headingFont"][]];
const sectionIds = sectionTypes.map((s) => s.type) as [SiteConfig["homepage"][number]["type"], ...SiteConfig["homepage"][number]["type"][]];

const link = z.object({ label: text(60), href });

const heroSlide = z.object({
  id,
  image,
  video: video.default(""),
  imagePhone: image.nullable(),
  alt: text(200),
  title: text(120),
  subtitle: text(240),
  ctaLabel: text(40),
  ctaHref: href.or(z.literal("")),
  focus,
  focusPhone: focus,
  textColor: z.enum(["light", "dark"]),
});

const homeSection = z.object({
  id,
  type: z.enum(sectionIds),
  enabled: z.boolean(),
  title: text(160),
  eyebrow: text(80),
  body: text(1200),
  image: image.nullable(),
  imageAlt: text(200),
  ctaLabel: text(40),
  ctaHref: href.or(z.literal("")),
  imageSide: z.enum(["left", "right"]),
  limit: z.number().int().min(1).max(48),
  width: z.union([z.literal(0), z.number().int().min(320).max(2560)]),
  height: z.union([z.literal(0), z.number().int().min(120).max(1200)]),
  spaceAbove: z.number().int().min(-1).max(240),
});

export const siteSchema = z.object({
  intro: z.object({
    enabled: z.boolean(),
    style: z.enum(introIds).catch("water"),
    content: z.enum(["auto", "text", "logo", "both"]),
    /** empty = the store name */
    text: text(40),
    logoUrl: image.nullable(),
    background: color,
    color,
    durationSeconds: z.number().min(1.2).max(5),
    showOn: z.enum(["always", "session"]),
  }),
  brand: z.object({
    name: text(60).min(1),
    tagline: text(160),
    logoMode: z.enum(["text", "image", "both"]).default("text"),
    logoUrl: image.nullable(),
    logoHeight: z.number().int().min(12).max(120),
    faviconUrl: image.nullable(),
  }),
  theme: z.object({
    ink: color,
    background: color,
    panel: color,
    accent: color,
    sale: color,
    line: color,
    headingFont: z.enum(fontIds),
    bodyFont: z.enum(fontIds),
    corners: z.enum(["square", "soft", "round"]),
    uppercaseLabels: z.boolean(),
    allowDarkMode: z.boolean(),
    dark: z.object({ ink: color, background: color, panel: color, accent: color, sale: color, line: color }),
  }),
  announcement: z.object({
    enabled: z.boolean(),
    messages: z.array(text(140)).max(10),
    background: color,
    text: color,
    intervalSeconds: z.number().min(2).max(30),
  }),
  hero: z.object({
    slides: z.array(heroSlide).max(8),
    autoplay: z.boolean(),
    intervalSeconds: z.number().min(2).max(30),
  }),
  homepage: z
    .array(homeSection)
    .max(20)
    .refine((list) => new Set(list.map((s) => s.id)).size === list.length, "Each section needs its own id"),
  navigation: z.object({ header: z.array(link).max(12), menuExtras: z.array(link).max(12) }),
  footer: z.object({
    about: text(600),
    perks: z.array(z.object({ title: text(60), body: text(160) })).max(8),
    columns: z.array(z.object({ title: text(60), links: z.array(link).max(12) })).max(6),
    showNewsletter: z.boolean(),
    newsletterTitle: text(120),
    social: z.array(link).max(12),
    copyright: text(300),
  }),
  seo: z.object({
    /** empty = the store name */
    homeTitle: text(120),
    appendStoreName: z.boolean(),
    description: text(300),
    /** comma-separated */
    keywords: text(300),
    shareImage: image.nullable(),
  }),
  copy: z.object({
    deliveryNote: text(200),
    returnsNote: text(200),
    emptyBag: text(120),
    searchPlaceholder: text(80),
    allProductsTitle: text(60),
    addToBag: text(30),
  }),
});

/** Fills missing keys from siteDefaults, then validates. */
export const siteSettingSchema = z.preprocess((v) => withSiteDefaults((v && typeof v === "object" ? v : {}) as Partial<SiteConfig>), siteSchema);

// ---- compile-time guard: schema output and SiteConfig must be mutually assignable ----
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const _sameShape: Exact<z.output<typeof siteSchema>, SiteConfig> = true;
void _sameShape;
const _defaultsValid: z.input<typeof siteSchema> = siteDefaults;
void _defaultsValid;
