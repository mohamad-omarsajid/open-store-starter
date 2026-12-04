import { cornerRadius, fontChoices, type SiteConfig } from "@/config/site";

const HEX = /^#[0-9a-f]{6}$/i;
const safe = (c: string, fallback: string) => (HEX.test(c) ? c : fallback);
const fontVar = (id: string) => (fontChoices.some((f) => f.id === id) ? `var(--font-${id})` : "var(--font-inter)");

/** localStorage key holding the shopper's choice ("dark" or "light"). */
export const COLOR_MODE_KEY = "store:color-mode";

/**
 * The store owner's theme as CSS variables. Tailwind's colour tokens all read
 * these variables, so changing them restyles the whole storefront. Values are
 * validated (hex colours, known fonts) before they reach CSS.
 *
 * Dark mode: when the owner allows it, the same tokens get the dark colours under
 * html[data-theme="dark"]. "White" (text on ink buttons) becomes the dark background
 * so buttons stay readable. Text and buttons over photos (.photo-text) keep the light colours.
 */
export function ThemeStyle({ theme, announcement, intro }: { theme: SiteConfig["theme"]; announcement: SiteConfig["announcement"]; intro?: SiteConfig["intro"] }) {
  const r = cornerRadius[theme.corners] ?? cornerRadius.square;
  const light = `--color-ink:${safe(theme.ink, "#111111")};
--color-brand:${safe(theme.ink, "#111111")};
--color-brand-deep:${safe(theme.ink, "#111111")};
--color-surface:${safe(theme.background, "#ffffff")};
--color-panel:${safe(theme.panel, "#ececea")};
--color-accent:${safe(theme.accent, "#e9e4da")};
--color-alert-ink:${safe(theme.sale, "#b0182c")};
--color-alert:${safe(theme.sale, "#b0182c")};
--color-line:${safe(theme.line, "#e4e4e1")};`;
  const d = theme.dark;
  const dark = theme.allowDarkMode && d
    ? `html[data-theme="dark"]{color-scheme:dark;
--color-ink:${safe(d.ink, "#f2f1ee")};
--color-brand:${safe(d.ink, "#f2f1ee")};
--color-brand-deep:${safe(d.ink, "#f2f1ee")};
--color-surface:${safe(d.background, "#121212")};
--color-panel:${safe(d.panel, "#1f1f1e")};
--color-accent:${safe(d.accent, "#34302a")};
--color-alert-ink:${safe(d.sale, "#ff6b7d")};
--color-alert:${safe(d.sale, "#ff6b7d")};
--color-line:${safe(d.line, "#2f2f2d")};
--color-white:${safe(d.background, "#121212")};
--color-brand-soft:color-mix(in srgb,var(--color-ink) 9%,var(--color-surface));
--color-accent-soft:color-mix(in srgb,var(--color-accent) 60%,var(--color-surface));
--color-lilac:color-mix(in srgb,var(--color-ink) 7%,var(--color-surface));
--color-ok-soft:#173326;
--color-ok:#6fd3a0;
}
${introDark(theme, intro)}
html[data-theme="dark"] .photo-text{color-scheme:light;--color-white:#ffffff;${light}}
html[data-theme="dark"] .on-dark :focus-visible{outline-color:var(--color-surface)}
html[data-theme="dark"] .photo-text :focus-visible{outline-color:#ffffff}`
    : "";
  const css = `:root{
${light}
--font-heading:${fontVar(theme.headingFont)};
--font-body:${fontVar(theme.bodyFont)};
--r-ui:${r.ui}px;
--r-card:${r.card}px;
--ann-bg:${safe(announcement.background, "#111111")};
--ann-fg:${safe(announcement.text, "#ffffff")};
}
body{background:var(--color-surface)}
${dark}
${theme.uppercaseLabels ? "" : ".store-root .uppercase{text-transform:none;letter-spacing:normal}"}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

/** In dark mode the opening animation follows the dark colours where it used the shop's own light ones. */
function introDark(theme: SiteConfig["theme"], intro?: SiteConfig["intro"]) {
  if (!intro) return "";
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const parts = [
    same(intro.background, theme.background) ? `--intro-bg:${safe(theme.dark.background, "#121212")}!important` : "",
    same(intro.color, theme.ink) ? `--intro-fg:${safe(theme.dark.ink, "#f2f1ee")}!important` : "",
  ].filter(Boolean);
  return parts.length ? `html[data-theme="dark"] .intro:not(.intro-preview){${parts.join(";")}}` : "";
}

/**
 * Runs before first paint (server-rendered inline script): applies the shopper's saved
 * light/dark choice so the page doesn't flash. The shop starts light; with dark mode
 * switched off by the owner, any saved choice is ignored.
 */
export function ColorModeGate({ allow }: { allow: boolean }) {
  const js = allow
    ? `try{if(localStorage.getItem("${COLOR_MODE_KEY}")==="dark")document.documentElement.dataset.theme="dark";else delete document.documentElement.dataset.theme}catch(e){}`
    : `delete document.documentElement.dataset.theme`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}
