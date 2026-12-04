import { siteDefaults, withSiteDefaults, type HeroSlide, type HomeSection, type Link, type SiteConfig } from "@/config/site";

/**
 * Makes a stored site config safe for the editor. `withSiteDefaults` fills
 * missing top-level parts, but an older save can still hold a part whose
 * LIST is missing or null (e.g. footer.columns[0].links). The editor maps over
 * every list, so each one is checked here and falls back to an empty list (or
 * the default where an empty one would be wrong). Unexpected shapes are kept
 * visible: only lists and missing fields are repaired, nothing is dropped.
 */
const list = <T>(v: unknown, fallback: T[] = []): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
const links = (v: unknown): Link[] =>
  list<Partial<Link>>(v).map((l) => ({ label: typeof l?.label === "string" ? l.label : "", href: typeof l?.href === "string" ? l.href : "/" }));

export function normalizeSite(stored: Partial<SiteConfig> | null | undefined): SiteConfig {
  const c = withSiteDefaults(stored ?? {});
  const slideBase = siteDefaults.hero.slides[0];
  return {
    ...c,
    intro: { ...siteDefaults.intro, ...(c.intro ?? {}) },
    hero: {
      ...c.hero,
      slides: list<Partial<HeroSlide>>(c.hero.slides).map((s, i) => ({
        ...slideBase,
        image: "",
        imagePhone: null,
        alt: "",
        title: "",
        subtitle: "",
        id: `slide-${i}`,
        ...s,
      })),
    },
    homepage: list<HomeSection>(c.homepage, siteDefaults.homepage),
    announcement: { ...c.announcement, messages: list<string>(c.announcement.messages).map((m) => (typeof m === "string" ? m : "")) },
    navigation: { header: links(c.navigation.header), menuExtras: links(c.navigation.menuExtras) },
    footer: {
      ...c.footer,
      perks: list<{ title?: string; body?: string }>(c.footer.perks).map((p) => ({ title: p?.title ?? "", body: p?.body ?? "" })),
      columns: list<{ title?: string; links?: unknown }>(c.footer.columns).map((col) => ({ title: col?.title ?? "", links: links(col?.links) })),
      social: links(c.footer.social),
    },
    seo: { ...siteDefaults.seo, ...c.seo, keywords: typeof c.seo?.keywords === "string" ? c.seo.keywords : "" },
    copy: { ...siteDefaults.copy, ...c.copy },
  };
}
