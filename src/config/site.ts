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
export const introStyles = [
  { id: "water", label: "Water filling", note: "The name or logo fills up with a rising wave" },
  { id: "draw", label: "Outline draw", note: "Letters are drawn as outlines, then filled in" },
  { id: "reveal", label: "Slide up", note: "The name slides up from behind a line" },
  { id: "fade", label: "Fade and zoom", note: "A soft fade with a gentle zoom" },
  { id: "curtain", label: "Curtain", note: "The name shows, then two panels open like curtains" },
] as const;
export type IntroStyle = (typeof introStyles)[number]["id"];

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
};

export type SiteConfig = {
  /** Opening animation shown when the shop loads (reload or arriving from a link). */
  intro: {
    enabled: boolean;
    style: IntroStyle;
    /** show the name as text, or a logo image */
    content: "text" | "logo";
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
    /** if set, shown instead of the name in the header */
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
  ...s,
});

export const siteDefaults: SiteConfig = {
  intro: {
    enabled: true,
    style: "water",
    content: "text",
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
        image: u("1700150607117-ebff107cbe2b"),
        imagePhone: null,
        alt: "A man in a moss green knit sweater sitting against a pale wall",
        title: "Winter knits",
        subtitle: "Chunky, soft and made for layering.",
        ctaLabel: "Shop knitwear",
        ctaHref: "/shop?cat=knitwear",
        focus: "60% 30%",
        focusPhone: "22% 40%",
        textColor: "light",
      },
      {
        id: "s2",
        image: u("1645819134235-3a84d184644f"),
        imagePhone: null,
        alt: "A woman in a camel coat and sunglasses against a blue sky",
        title: "The outerwear edit",
        subtitle: "Coats and jackets for every forecast.",
        ctaLabel: "Shop jackets & coats",
        ctaHref: "/shop?cat=outerwear",
        focus: "40% 30%",
        focusPhone: "46% 30%",
        textColor: "light",
      },
      {
        id: "s3",
        image: u("1603189343302-e603f7add05a"),
        imagePhone: null,
        alt: "A silhouette in a wide-sleeved black jacket against a white background",
        title: "New in",
        subtitle: "Fresh drops every week.",
        ctaLabel: "Shop new arrivals",
        ctaHref: "/shop?sort=new",
        focus: "35% 25%",
        focusPhone: "30% 30%",
        textColor: "light",
      },
    ],
  },
  homepage: [
    section({ id: "hero", type: "hero" }),
    section({ id: "categories", type: "categories", title: "Shop by category" }),
    section({ id: "departments", type: "departments", title: "Shop by department" }),
    section({ id: "new-in", type: "newIn", title: "New in", limit: 8 }),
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
    intro: { ...siteDefaults.intro, ...s.intro },
    brand: { ...siteDefaults.brand, ...s.brand },
    theme: { ...siteDefaults.theme, ...s.theme },
    announcement: { ...siteDefaults.announcement, ...s.announcement },
    hero: { ...siteDefaults.hero, ...s.hero },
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
