import type { Link, SiteConfig } from "@/config/site";

export type SiteProblem = { page: "intro" | "brand" | "theme" | "home" | "announcement" | "navigation" | "seo"; field: string; message: string };

export const HEX = /^#[0-9a-fA-F]{6}$/;
/** Links may be a site path (/shop), https://… or mailto:… only. */
export const isSafeLink = (v: string) => /^\/(?!\/)\S*$/.test(v) || /^https:\/\/[^\s/]+\S*$/.test(v) || /^mailto:[^\s@]+@[^\s@]+$/.test(v);
/** Images: https:// links or files uploaded here (/uploads/…). */
const isImage = (v: string | null) => v === null || /^https:\/\/\S+$/.test(v) || /^\/(uploads|demo)\/\S+$/.test(v);
/** Hero videos: https:// links or the store's own files, .mp4 or .webm. */
const isVideo = (v: string) =>
  v === "" || ((/^https:\/\/[^\s"'()<>;]+$/.test(v) || /^\/(uploads|demo)\/[A-Za-z0-9._/-]+\.(mp4|webm)$/.test(v)) && !v.includes(".."));

/** Same limits the server enforces. */
export const LIMITS = { slides: 8, sections: 20, messages: 10, columns: 6, links: 12 } as const;

export const linkHint = "A page on this site (/shop), a full https:// link, or mailto:";

/** Every rule the editor enforces before saving. `field` ids match the inputs' data-field. */
export function validateSite(c: SiteConfig): SiteProblem[] {
  const out: SiteProblem[] = [];
  const p = (page: SiteProblem["page"], field: string, message: string) => out.push({ page, field, message });
  const links = (page: SiteProblem["page"], base: string, list: Link[]) =>
    list.forEach((l, i) => {
      if (!l.label.trim()) p(page, `${base}.${i}.label`, "Every link needs a label.");
      if (!isSafeLink(l.href.trim())) p(page, `${base}.${i}.href`, `“${l.href || "(empty)"}” isn't allowed. ${linkHint}.`);
    });

  // Opening animation
  if (!HEX.test(c.intro.background)) p("intro", "intro.background", "The background must be a colour like #ffffff.");
  if (!HEX.test(c.intro.color)) p("intro", "intro.color", "The colour must be a colour like #111111.");
  if (!isImage(c.intro.logoUrl)) p("intro", "intro.logoUrl", "The logo must be an https:// image link or an uploaded file.");
  if (c.intro.enabled && (c.intro.content === "logo" || c.intro.content === "both") && !c.intro.logoUrl && !c.brand.logoUrl)
    p("intro", "intro.logoUrl", "Choose a logo for the animation, or add one in Brand, or show the name as text.");
  if (c.intro.durationSeconds < 1.2 || c.intro.durationSeconds > 5) p("intro", "intro.durationSeconds", "The length must be between 1.2 and 5 seconds.");

  // Brand
  if (!c.brand.name.trim()) p("brand", "brand.name", "The store needs a name.");
  if (!isImage(c.brand.logoUrl)) p("brand", "brand.logoUrl", "The logo must be an https:// image link.");
  if (!isImage(c.brand.faviconUrl)) p("brand", "brand.faviconUrl", "The favicon must be an https:// image link.");

  // Theme
  for (const k of ["ink", "background", "panel", "accent", "sale", "line"] as const)
    if (!HEX.test(c.theme[k])) p("theme", `theme.${k}`, `${k[0].toUpperCase()}${k.slice(1)} must be a colour like #111111.`);
  for (const k of ["ink", "background", "panel", "accent", "sale", "line"] as const)
    if (!HEX.test(c.theme.dark[k])) p("theme", `theme.dark.${k}`, `Dark mode ${k} must be a colour like #111111.`);

  // Announcement
  if (c.announcement.enabled && !c.announcement.messages.some((m) => m.trim()))
    p("announcement", "announcement.messages", "Add a message, or switch the bar off.");
  if (!HEX.test(c.announcement.background)) p("announcement", "announcement.background", "Background must be a colour like #111111.");
  if (!HEX.test(c.announcement.text)) p("announcement", "announcement.text", "Text colour must be a colour like #ffffff.");

  // Home page
  const heroOn = c.homepage.some((s) => s.type === "hero" && s.enabled);
  if (heroOn && !c.hero.slides.length) p("home", "hero.slides", "The hero is switched on but has no slides. Add one, or switch the hero off.");
  c.hero.slides.forEach((s, i) => {
    if (!s.image || !isImage(s.image)) p("home", `hero.${i}.image`, `Slide ${i + 1} needs an image.`);
    if (!isVideo(s.video ?? "")) p("home", `hero.${i}.video`, `Slide ${i + 1}: the video must be an https:// link to an .mp4 or .webm file.`);
    if (s.imagePhone && !isImage(s.imagePhone)) p("home", `hero.${i}.imagePhone`, `Slide ${i + 1}: the phone image must be an https:// link.`);
    if (!s.alt.trim()) p("home", `hero.${i}.alt`, `Slide ${i + 1} needs alt text (what the photo shows).`);
    if (s.ctaLabel.trim() && !isSafeLink(s.ctaHref.trim())) p("home", `hero.${i}.ctaHref`, `Slide ${i + 1}: the button link isn't allowed. ${linkHint}.`);
  });
  c.homepage.forEach((s, i) => {
    if (s.type === "banner") {
      if (!s.title.trim()) p("home", `home.${i}.title`, `Banner “${s.eyebrow || i + 1}” needs a title.`);
      if (s.image && !s.imageAlt.trim()) p("home", `home.${i}.imageAlt`, `Banner “${s.title || i + 1}” needs alt text for its image.`);
      if (!isImage(s.image)) p("home", `home.${i}.image`, `Banner “${s.title || i + 1}”: the image must be an https:// link.`);
    }
    if (s.ctaLabel.trim() && !isSafeLink(s.ctaHref.trim())) p("home", `home.${i}.ctaHref`, `Section “${s.title || i + 1}”: the button link isn't allowed.`);
    if (s.type === "text" && !s.title.trim() && !s.body.trim()) p("home", `home.${i}.body`, "A text block needs a title or some text.");
  });

  // Navigation & footer
  links("navigation", "navigation.header", c.navigation.header);
  links("navigation", "navigation.menuExtras", c.navigation.menuExtras);
  c.footer.columns.forEach((col, i) => {
    if (!col.title.trim()) p("navigation", `footer.columns.${i}.title`, "Every footer column needs a title.");
    links("navigation", `footer.columns.${i}.links`, col.links);
  });
  links("navigation", "footer.social", c.footer.social);
  c.footer.perks.forEach((pk, i) => !pk.title.trim() && p("navigation", `footer.perks.${i}.title`, "Every perk needs a title."));

  // SEO
  if (!c.copy.addToBag.trim()) p("seo", "copy.addToBag", "The add-to-bag button needs some text.");
  if (!c.copy.allProductsTitle.trim()) p("seo", "copy.allProductsTitle", "The all-products title can't be empty.");
  if (!isImage(c.seo.shareImage)) p("seo", "seo.shareImage", "The share image must be an https:// image link.");
  return out;
}

/** WCAG contrast ratio between two #rrggbb colours (1–21). */
export function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  if (!HEX.test(a) || !HEX.test(b)) return 21;
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
