import { cornerRadius, fontChoices, type SiteConfig } from "@/config/site";

const HEX = /^#[0-9a-f]{6}$/i;
const safe = (c: string, fallback: string) => (HEX.test(c) ? c : fallback);
const fontVar = (id: string) => (fontChoices.some((f) => f.id === id) ? `var(--font-${id})` : "var(--font-inter)");

/**
 * The store owner's theme as CSS variables. Tailwind's colour tokens all read
 * these variables, so changing them restyles the whole storefront. Values are
 * validated (hex colours, known fonts) before they reach CSS.
 */
export function ThemeStyle({ theme, announcement }: { theme: SiteConfig["theme"]; announcement: SiteConfig["announcement"] }) {
  const r = cornerRadius[theme.corners] ?? cornerRadius.square;
  const css = `:root{
--color-ink:${safe(theme.ink, "#111111")};
--color-brand:${safe(theme.ink, "#111111")};
--color-brand-deep:${safe(theme.ink, "#111111")};
--color-surface:${safe(theme.background, "#ffffff")};
--color-panel:${safe(theme.panel, "#ececea")};
--color-accent:${safe(theme.accent, "#e9e4da")};
--color-alert-ink:${safe(theme.sale, "#b0182c")};
--color-alert:${safe(theme.sale, "#b0182c")};
--color-line:${safe(theme.line, "#e4e4e1")};
--font-heading:${fontVar(theme.headingFont)};
--font-body:${fontVar(theme.bodyFont)};
--r-ui:${r.ui}px;
--r-card:${r.card}px;
--ann-bg:${safe(announcement.background, "#111111")};
--ann-fg:${safe(announcement.text, "#ffffff")};
}
body{background:var(--color-surface)}
${theme.uppercaseLabels ? "" : ".store-root .uppercase{text-transform:none;letter-spacing:normal}"}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
