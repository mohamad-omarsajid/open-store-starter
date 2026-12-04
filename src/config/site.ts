/**
 * Everything about how the storefront looks and reads that the store owner
 * can change from /admin → Appearance, without touching code.
 *
 * This file is the CONTRACT shared by three parts:
 *  - the backend stores it as the `site` setting (zod schema in
 *    src/server/settings.ts must accept exactly this shape),
 *  - the admin Appearance editor edits it,
 *  - the storefront renders from it.
 * Without a database the storefront uses `siteDefaults` below.
 *
 * Keep it plain JSON (no functions, no Dates) so it round-trips through the DB.
 */

// ---------- Fonts ----------
/** Fonts the theme can pick from. Each is loaded by next/font in app/layout.tsx (only used ones download). */
export const fontChoices = [
  { id: "inter-tight", label: "Inter Tight", kind: "sans" },
  { id: "inter", label: "Inter", kind: "sans" },
  { id: "manrope", label: "Manrope", kind: "sans" },
  { id: "archivo", label: "Archivo", kind: "sans" },
  { id: "space-grotesk", label: "Space Grotesk", kind: "sans" },
  { id: "dm-sans", label: "DM Sans", kind: "sans" },
  { id: "playfair", label: "Playfair Display", kind: "serif" },
  { id: "cormorant", label: "Cormorant Garamond", kind: "serif" },
] as const;
export type FontId = (typeof fontChoices)[number]["id"];

// ---------- Opening animation ----------
/** What the opening animation shows: the name, the logo image, or both. */
export type IntroShows = "text" | "logo" | "both";

/** Each style suits one kind of logo; water works for all three. */
export const introStyles = [
  { id: "water", label: "Water filling", note: "Fills up with a rising wave", for: ["text", "logo", "both"] },
  { id: "rise", label: "Letters rise", note: "Each letter rises into place, one after another", for: ["text"] },
  { id: "spread", label: "Letters gather", note: "Wide-spaced letters drift together and sharpen", for: ["text"] },
  { id: "pop", label: "Pop in", note: "The logo springs in from small, with a soft bounce", for: ["logo"] },
  { id: "wipe", label: "Wipe in", note: "The logo is revealed from left to right", for: ["logo"] },
  { id: "stack", label: "Logo, then name", note: "The logo pops in, then the name rises below it", for: ["both"] },
  { id: "side", label: "Side by side", note: "The logo slides aside and the name wipes in next to it", for: ["both"] },
] as const satisfies readonly { id: string; label: string; note: string; for: readonly IntroShows[] }[];
export type IntroStyle = (typeof introStyles)[number]["id"];

export const stylesFor = (shows: IntroShows) => introStyles.filter((x) => (x.for as readonly IntroShows[]).includes(shows));

/**
 * What the animation shows once "auto" is resolved against the brand logo,
 * and a style that suits it (an unsuited style falls back to water).
 * A logo is only shown when there is one to show.
 */
export function resolveIntro(intro: SiteConfig["intro"], brand: SiteConfig["brand"]): { shows: IntroShows; style: IntroStyle; logo: string | null } {
  const logo = intro.logoUrl || brand.logoUrl || null;
  let shows: IntroShows = intro.content === "auto" ? (brand.logoMode === "image" ? "logo" : brand.logoMode === "both" ? "both" : "text") : intro.content;
  if (shows !== "text" && !logo) shows = "text";
  const style = stylesFor(shows).some((x) => x.id === intro.style) ? intro.style : "water";
  return { shows, style, logo: shows === "text" ? null : logo };
}

// ---------- Home page sections ----------
export const sectionTypes = [
  { type: "hero", label: "Hero slider", note: "Full-width photo slides with a button each" },
  { type: "categories", label: "Category tiles", note: "One photo tile per category (photos are set in Catalog → Categories)" },
  { type: "departments", label: "Departments", note: "Big photo tiles, e.g. Men / Women / Juniors (photos are set in Catalog → Departments)" },
  { type: "newIn", label: "New in", note: "Newest products with a tab per department" },
  { type: "banner", label: "Feature banner", note: "Photo beside a headline, text and button" },
  { type: "sale", label: "On sale", note: "Products that are discounted right now" },
  { type: "bestsellers", label: "Best sellers", note: "Most popular products" },
  { type: "text", label: "Text block", note: "A heading and a paragraph, centred" },
  { type: "featured", label: "Featured products", note: "Products you mark as Featured in Catalog → Products" },
  { type: "recentlyViewed", label: "Recently viewed", note: "The shopper's own recently viewed products (hidden until they've viewed some)" },
] as const;
export type SectionType = (typeof sectionTypes)[number]["type"];

export type Link = { label: string; href: string };

export type HeroSlide = {
  id: string;
  image: string;
  /**
   * Optional looping video (muted, no sound) shown instead of the photo. The photo
   * stays as its first frame and is what phones on data saver and people who
   * prefer less motion see. "" = photo only.
   */
  video: string;
  /** optional different crop/photo for phones */
  imagePhone: string | null;
  alt: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  /** CSS object-position, e.g. "50% 30%" */
  focus: string;
  focusPhone: string;
  /** text colour over the photo */
  textColor: "light" | "dark";
};

export type HomeSection = {
  id: string;
  type: SectionType;
  enabled: boolean;
  /** heading shown above the section (ignored by hero) */
  title: string;
  // banner / text block content (other types ignore these)
  eyebrow: string;
  body: string;
  image: string | null;
  imageAlt: string;
  ctaLabel: string;
  ctaHref: string;
  /** banner: photo on the left or right */
  imageSide: "left" | "right";
  /** product rows: how many to show */
  limit: number;
  /** size, set by dragging in /admin → Edit sections. 0 / -1 = the section's normal size */
  /** content width in px (SECTION_FULL_WIDTH = edge to edge); 0 = normal */
  width: number;
  /** height in px (hero, banner, text block; tile height for category/department tiles); 0 = normal */
  height: number;
  /** space above the section in px; -1 = normal */
  spaceAbove: number;
};

/** Width value meaning "edge to edge". */
export const SECTION_FULL_WIDTH = 2560;
export const SECTION_SIZE_LIMITS = { width: [320, SECTION_FULL_WIDTH], height: [120, 1200], spaceAbove: [0, 240] } as const;

/**
 * Each section type's normal size (what 0 / -1 mean), used by the shop and the admin's layout
 * preview. height null = it grows with its content (product rows) and can't be dragged.
 * For category and department tiles the height is the height of each photo tile.
 */
export const sectionSizeDefaults: Record<SectionType, { width: number; height: number | null; spaceAbove: number; heightLabel?: string }> = {
  hero: { width: SECTION_FULL_WIDTH, height: 560, spaceAbove: 0 },
  categories: { width: 1440, height: 320, spaceAbove: 56, heightLabel: "Tile height" },
  departments: { width: 1440, height: 540, spaceAbove: 56, heightLabel: "Tile height" },
  newIn: { width: 1440, height: null, spaceAbove: 80 },
  banner: { width: 1440, height: 560, spaceAbove: 80 },
  sale: { width: 1440, height: null, spaceAbove: 80 },
  bestsellers: { width: 1440, height: null, spaceAbove: 80 },
  text: { width: 760, height: 200, spaceAbove: 80, heightLabel: "Minimum height" },
  featured: { width: 1440, height: null, spaceAbove: 80 },
  recentlyViewed: { width: 1440, height: null, spaceAbove: 80 },
};

/** The CSS variables a section's wrapper sets (only for sizes the owner changed). */
export function sectionSizeVars(s: Pick<HomeSection, "type" | "width" | "height" | "spaceAbove">): Record<string, string> {
  const v: Record<string, string> = {};
  const d = sectionSizeDefaults[s.type];
  if (s.width > 0) v["--sec-w"] = s.width >= SECTION_FULL_WIDTH ? "100%" : `${s.width}px`;
  if (s.height > 0 && d?.height !== null) {
    v["--sec-h"] = `${s.height}px`;
    v["--sec-h-m"] = `min(${Math.round(s.height * 0.7)}px, 85svh)`;
  }
  if (s.spaceAbove >= 0) {
    v["--sec-gap"] = `${s.spaceAbove}px`;
    v["--sec-gap-m"] = `${Math.round(s.spaceAbove * 0.7)}px`;
  }
  return v;
}

export type SiteConfig = {
  /** Opening animation shown when the shop loads (reload or arriving from a link). */
  intro: {
    enabled: boolean;
    style: IntroStyle;
    /** "auto" follows the brand logo (name, image, or both); or force one */
    content: "auto" | IntroShows;
    /** text to show; empty = the store name */
    text: string;
    /** logo to show; empty = the brand logo */
    logoUrl: string | null;
    background: string;
    /** colour of the filled text/logo and the wave */
    color: string;
    /** total time on screen, 1.2–5 seconds */
    durationSeconds: number;
    /** "always": every full page load; "session": once per browser session */
    showOn: "always" | "session";
  };
  brand: {
    name: string;
    tagline: string;
    /** header shows the name as text, the logo image, or the logo with the name beside it */
    logoMode: "text" | "image" | "both";
    logoUrl: string | null;
    /** logo height in px in the header */
    logoHeight: number;
    faviconUrl: string | null;
  };
  theme: {
    /** text and primary buttons */
    ink: string;
    /** page background */
    background: string;
    /** soft panels behind photos and boxes */
    panel: string;
    /** quiet highlight (chips, notices) */
    accent: string;
    /** sale prices, errors */
    sale: string;
    /** hairlines */
    line: string;
    headingFont: FontId;
    bodyFont: FontId;
    /** corner style for buttons, inputs, cards and photos */
    corners: "square" | "soft" | "round";
    /** small labels and buttons in CAPITALS with letter spacing */
    uppercaseLabels: boolean;
    /** shoppers see a light/dark switch in the header (the shop always starts light) */
    allowDarkMode: boolean;
    /** the colours used when a shopper switches to dark mode */
    dark: { ink: string; background: string; panel: string; accent: string; sale: string; line: string };
  };
  announcement: {
    enabled: boolean;
    messages: string[];
    background: string;
    text: string;
    intervalSeconds: number;
  };
  hero: {
    slides: HeroSlide[];
    autoplay: boolean;
    intervalSeconds: number;
  };
  /** Home page, top to bottom. Reorder, hide, retitle. */
  homepage: HomeSection[];
  navigation: {
    /** links in the middle of the header (desktop) */
    header: Link[];
    /** extra links in the slide-out menu, under the categories */
    menuExtras: Link[];
  };
  footer: {
    about: string;
    perks: { title: string; body: string }[];
    columns: { title: string; links: Link[] }[];
    showNewsletter: boolean;
    newsletterTitle: string;
    social: { label: string; href: string }[];
    copyright: string;
  };
  seo: {
    /** browser-tab and Google title of the home page (empty = the store name) */
    homeTitle: string;
    /** add " | Store name" after every other page's title */
    appendStoreName: boolean;
    /** Google description of the home page (and default for other pages) */
    description: string;
    /** comma-separated keywords */
    keywords: string;
    /** picture shown when the shop is shared on social media */
    shareImage: string | null;
  };
  /** Short texts used across the shop */
  copy: {
    deliveryNote: string;
    returnsNote: string;
    emptyBag: string;
    /** hint inside the search box */
    searchPlaceholder: string;
    /** shop page title when nothing is filtered */
    allProductsTitle: string;
    /** main button on product pages */
    addToBag: string;
  };
};

// ---------- Defaults (today's design) ----------
const u = (id: string) => `https://images.unsplash.com/photo-${id}`;

const section = (s: Partial<HomeSection> & Pick<HomeSection, "id" | "type">): HomeSection => ({
  enabled: true,
  title: "",
  eyebrow: "",
  body: "",
  image: null,
  imageAlt: "",
  ctaLabel: "",
  ctaHref: "",
  imageSide: "left",
  limit: 8,
  width: 0,
  height: 0,
  spaceAbove: -1,
  ...s,
});

export const siteDefaults: SiteConfig = {
  intro: {
    enabled: true,
    style: "water",
    content: "auto",
    text: "",
    logoUrl: null,
    background: "#ffffff",
    color: "#111111",
    durationSeconds: 2.6,
    showOn: "always",
  },
  brand: {
    name: "Kiosk",
    tagline: "Everyday clothing for men, women and juniors",
    logoMode: "text",
    logoUrl: null,
    logoHeight: 28,
    faviconUrl: null,
  },
  theme: {
    ink: "#111111",
    background: "#ffffff",
    panel: "#ececea",
    accent: "#e9e4da",
    sale: "#b0182c",
    line: "#e4e4e1",
    headingFont: "inter-tight",
    bodyFont: "inter",
    corners: "square",
    uppercaseLabels: true,
    allowDarkMode: true,
    dark: { ink: "#f2f1ee", background: "#121212", panel: "#1f1f1e", accent: "#34302a", sale: "#ff6b7d", line: "#2f2f2d" },
  },
  announcement: {
    enabled: true,
    messages: ["Free delivery on orders over £35", "Order by 3pm for same-day dispatch", "Free returns within 30 days", "Cash on delivery available"],
    background: "#111111",
    text: "#ffffff",
    intervalSeconds: 4.5,
  },
  hero: {
    autoplay: true,
    intervalSeconds: 6,
    slides: [
      {
        id: "s1",
        image: u("1760337741510-1a4661e036fa"),
        video: "",
        imagePhone: null,
        alt: "Four models in jackets and coats standing against a red backdrop",
        title: "The new season",
        subtitle: "Coats, knits and denim for the colder months.",
        ctaLabel: "Shop now",
        ctaHref: "/shop",
        focus: "50% 30%",
        focusPhone: "50% 30%",
        textColor: "light",
      },
      {
        id: "s2",
        image: u("1698308022672-7aba47bf84f9"),
        video: "",
        imagePhone: null,
        alt: "A woman in a black off-shoulder dress by a lake",
        title: "Women",
        subtitle: "Dresses and evening pieces.",
        ctaLabel: "Shop women",
        ctaHref: "/shop?collection=women",
        focus: "45% 35%",
        focusPhone: "42% 40%",
        textColor: "light",
      },
      {
        id: "s3",
        image: u("1764593008677-f909daa03c94"),
        video: "",
        imagePhone: null,
        alt: "A man in a brown tailored jacket and sunglasses in a narrow street",
        title: "Men",
        subtitle: "Tailoring and outerwear, made to last.",
        ctaLabel: "Shop men",
        ctaHref: "/shop?collection=men",
        focus: "55% 12%",
        focusPhone: "56% 20%",
        textColor: "light",
      },
      {
        id: "s4",
        image: u("1633655442432-620aa55d7ac1"),
        video: "",
        imagePhone: null,
        alt: "Jackets and shirts on a copper rail in a bright shop",
        title: "New in",
        subtitle: "Fresh drops every week.",
        ctaLabel: "Shop new arrivals",
        ctaHref: "/shop?sort=new",
        focus: "50% 40%",
        focusPhone: "35% 50%",
        textColor: "dark",
      },
    ],
  },
  homepage: [
    section({ id: "hero", type: "hero" }),
    section({ id: "new-in", type: "newIn", title: "New in", limit: 8 }),
    section({ id: "categories", type: "categories", title: "Shop by category" }),
    section({ id: "departments", type: "departments", title: "Shop by department" }),
    section({
      id: "denim",
      type: "banner",
      eyebrow: "The denim edit",
      title: "Denim jackets, light to washed black.",
      body: "Rigid 12 oz denim that softens the more you wear it. Truckers, crops and a sherpa-lined winter one.",
      image: u("1516257984-b1b4d707412e"),
      imageAlt: "A man in a light wash denim jacket",
      ctaLabel: "Shop denim",
      ctaHref: "/shop?q=denim%20jacket",
    }),
    section({ id: "sale", type: "sale", title: "On sale", limit: 4 }),
    section({ id: "best", type: "bestsellers", title: "Best sellers", enabled: false, limit: 8 }),
    section({ id: "featured", type: "featured", title: "Featured", enabled: false, limit: 8 }),
    section({ id: "recent", type: "recentlyViewed", title: "Recently viewed", limit: 8 }),
    section({ id: "about", type: "text", title: "Made to be worn", body: "Everyday clothing in honest fabrics, priced fairly and shipped fast.", enabled: false }),
  ],
  navigation: {
    header: [
      { label: "Men", href: "/shop?collection=men" },
      { label: "Women", href: "/shop?collection=women" },
      { label: "Juniors", href: "/shop?collection=juniors" },
    ],
    menuExtras: [
      { label: "New in", href: "/shop?sort=new" },
      { label: "Sale", href: "/shop?sale=1" },
    ],
  },
  footer: {
    about: "Everyday clothing for men, women and juniors.",
    perks: [
      { title: "Free delivery", body: "On orders over £35" },
      { title: "Free returns", body: "Within 30 days" },
      { title: "Cash on delivery", body: "Pay when it arrives" },
      { title: "Secure checkout", body: "Card, PayPal or cash" },
    ],
    columns: [
      {
        title: "Shop",
        links: [
          { label: "Men", href: "/shop?collection=men" },
          { label: "Women", href: "/shop?collection=women" },
          { label: "Juniors", href: "/shop?collection=juniors" },
          { label: "New in", href: "/shop?sort=new" },
          { label: "Sale", href: "/shop?sale=1" },
        ],
      },
      {
        title: "Help",
        links: [
          { label: "Track an order", href: "/track" },
          { label: "Your account", href: "/account" },
          { label: "Contact us", href: "mailto:help@example.com" },
          { label: "Privacy policy", href: "/privacy" },
        ],
      },
    ],
    showNewsletter: true,
    newsletterTitle: "Get new arrivals first",
    social: [],
    copyright: "Built on an open source e-commerce starter. Photos from Unsplash.",
  },
  seo: {
    homeTitle: "",
    appendStoreName: true,
    description: "Everyday essentials, new arrivals and offers. Free delivery over £35, cash on delivery and free returns.",
    keywords: "",
    shareImage: null,
  },
  copy: {
    deliveryNote: "Free delivery over £35. Order by 3pm for same-day dispatch.",
    returnsNote: "Free returns within 30 days.",
    emptyBag: "Your bag is empty",
    searchPlaceholder: "Search products…",
    allProductsTitle: "All products",
    addToBag: "Add to bag",
  },
};

/** Fill any missing parts of a stored config from the defaults (older saves, partial edits). */
export function withSiteDefaults(stored: Partial<SiteConfig> | null | undefined): SiteConfig {
  const s = stored ?? {};
  return {
    intro: (() => {
      const i = { ...siteDefaults.intro, ...s.intro };
      // Styles from older versions (draw, reveal, fade, curtain) become water.
      return { ...i, style: introStyles.some((x) => x.id === i.style) ? i.style : "water" };
    })(),
    // Older saves have no logoMode: a saved logo meant "show the image".
    brand: { ...siteDefaults.brand, ...(s.brand?.logoUrl && !s.brand.logoMode ? { logoMode: "image" as const } : {}), ...s.brand },
    theme: { ...siteDefaults.theme, ...s.theme, dark: { ...siteDefaults.theme.dark, ...s.theme?.dark } },
    announcement: { ...siteDefaults.announcement, ...s.announcement },
    hero: { ...siteDefaults.hero, ...s.hero, slides: (s.hero?.slides ?? siteDefaults.hero.slides).map((x) => ({ ...x, video: x.video ?? "" })) },
    homepage: s.homepage?.length ? s.homepage.map((x) => ({ ...section({ id: x.id, type: x.type }), ...x })) : siteDefaults.homepage,
    navigation: { ...siteDefaults.navigation, ...s.navigation },
    footer: { ...siteDefaults.footer, ...s.footer },
    seo: (({ homeTitle, appendStoreName, description, keywords, shareImage }) => ({ homeTitle, appendStoreName, description, keywords, shareImage }))({ ...siteDefaults.seo, ...s.seo }),
    copy: { ...siteDefaults.copy, ...s.copy },
  };
}

/** Corner radius in px for each corner style. */
export const cornerRadius: Record<SiteConfig["theme"]["corners"], { ui: number; card: number }> = {
  square: { ui: 0, card: 0 },
  soft: { ui: 6, card: 10 },
  round: { ui: 999, card: 18 },
};
