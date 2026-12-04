"use client";

import { useDeferredValue } from "react";
import { cornerRadius, fontChoices, type SiteConfig } from "@/config/site";
import { Toggle } from "../form-kit";
import { Panel } from "../ui";
import { ColorInput } from "./fields";
import { PageProblems, ResetPart, useSite } from "./provider";
import { contrast } from "./validate";

const fontVar = (id: string) => `var(--font-${id}), ui-sans-serif, system-ui, sans-serif`;

const colours: { key: "ink" | "background" | "panel" | "accent" | "sale" | "line"; label: string; hint: string }[] = [
  { key: "ink", label: "Ink", hint: "Text and main buttons" },
  { key: "background", label: "Background", hint: "The page" },
  { key: "panel", label: "Panel", hint: "Behind photos and boxes" },
  { key: "accent", label: "Accent", hint: "Chips and notices" },
  { key: "sale", label: "Sale", hint: "Sale prices and errors" },
  { key: "line", label: "Lines", hint: "Hairlines and borders" },
];

export function ThemeEditor() {
  const { draft, update } = useSite();
  // The previews follow a moment behind, so dragging in a colour picker stays smooth.
  const preview = useDeferredValue(draft);
  const t = draft.theme;
  const set = (patch: Partial<SiteConfig["theme"]>) => update((d) => ({ ...d, theme: { ...d.theme, ...patch } }));
  const inkOnBg = contrast(t.ink, t.background);
  const whiteOnInk = contrast("#ffffff", t.ink);
  const saleOnBg = contrast(t.sale, t.background);
  const d = t.dark;
  const setDark = (patch: Partial<SiteConfig["theme"]["dark"]>) => update((x) => ({ ...x, theme: { ...x.theme, dark: { ...x.theme.dark, ...patch } } }));

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-6">
        <PageProblems page="theme" />
        <Panel title="Colours" action={<ResetPart part="theme" label="Theme" />}>
          <div className="grid gap-4 sm:grid-cols-2">
            {colours.map((c) => (
              <ColorInput key={c.key} label={c.label} hint={c.hint} value={t[c.key]} onChange={(v) => set({ [c.key]: v })} field={`theme.${c.key}`} />
            ))}
          </div>
          <ul className="mt-4 space-y-2" aria-live="polite">
            <ContrastRow ok={inkOnBg >= 4.5} ratio={inkOnBg} what="Ink text on the background" />
            <ContrastRow ok={whiteOnInk >= 4.5} ratio={whiteOnInk} what="White text on ink buttons" />
            <ContrastRow ok={saleOnBg >= 4.5} ratio={saleOnBg} what="Sale prices on the background" />
          </ul>
        </Panel>

        <Panel title="Dark mode">
          <Toggle
            checked={t.allowDarkMode}
            onChange={(v) => set({ allowDarkMode: v })}
            label="Let shoppers switch to dark mode"
            hint="Shows a moon/sun button in the shop's header. The shop always opens in light mode; a shopper's choice is remembered on their device."
          />
          {t.allowDarkMode ? (
            <>
              <p className="mt-5 mb-3 text-sm font-semibold">Dark mode colours</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {colours.map((c) => (
                  <ColorInput
                    key={c.key}
                    label={c.label}
                    hint={c.hint}
                    value={d[c.key]}
                    onChange={(v) => setDark({ [c.key]: v })}
                    field={`theme.dark.${c.key}`}
                  />
                ))}
              </div>
              <ul className="mt-4 space-y-2" aria-live="polite">
                <ContrastRow ok={contrast(d.ink, d.background) >= 4.5} ratio={contrast(d.ink, d.background)} what="Dark mode: text on the background" />
                <ContrastRow ok={contrast(d.background, d.ink) >= 4.5} ratio={contrast(d.background, d.ink)} what="Dark mode: button text on buttons" />
                <ContrastRow
                  ok={contrast(d.sale, d.background) >= 4.5}
                  ratio={contrast(d.sale, d.background)}
                  what="Dark mode: sale prices on the background"
                />
              </ul>
              <div className="mt-5">
                <ThemePreview config={{ ...preview, theme: { ...preview.theme, ...preview.theme.dark } }} title="Dark mode preview" />
              </div>
            </>
          ) : null}
        </Panel>

        <Panel title="Fonts">
          <FontPicker legend="Headings" value={t.headingFont} onChange={(v) => set({ headingFont: v })} />
          <div className="mt-5">
            <FontPicker legend="Body text" value={t.bodyFont} onChange={(v) => set({ bodyFont: v })} />
          </div>
        </Panel>

        <Panel title="Shape and labels">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Corners on buttons, inputs, cards and photos</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["square", "soft", "round"] as const).map((c) => (
                <label
                  key={c}
                  className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 p-3 text-sm font-semibold ${t.corners === c ? "border-ink" : "border-line"}`}
                >
                  <input type="radio" name="corners" checked={t.corners === c} onChange={() => set({ corners: c })} className="sr-only" />
                  <span aria-hidden className="h-8 w-16 bg-ink" style={{ borderRadius: cornerRadius[c].ui === 999 ? 999 : cornerRadius[c].ui }} />
                  {c[0].toUpperCase() + c.slice(1)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-5">
            <Toggle
              checked={t.uppercaseLabels}
              onChange={(v) => set({ uppercaseLabels: v })}
              label="Small labels and buttons in CAPITALS"
              hint="With wider letter spacing, like most fashion shops."
            />
          </div>
        </Panel>
      </div>
      <div className="min-w-0">
        <div className="xl:sticky xl:top-6">
          <ThemePreview config={preview} />
        </div>
      </div>
    </div>
  );
}

function ContrastRow({ ok, ratio, what }: { ok: boolean; ratio: number; what: string }) {
  return (
    <li className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[15px] ${ok ? "bg-ok-soft text-ok" : "bg-alert/10 text-alert-ink"}`}>
      <span aria-hidden className="font-bold">
        {ok ? "✓" : "!"}
      </span>
      <span>
        {what}: {ratio.toFixed(1)}:1 {ok ? "(easy to read)" : "is below 4.5:1, so some people will struggle to read it. Pick a darker or lighter colour."}
      </span>
    </li>
  );
}

function FontPicker({ legend, value, onChange }: { legend: string; value: string; onChange: (v: (typeof fontChoices)[number]["id"]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {fontChoices.map((f) => (
          <label
            key={f.id}
            className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2.5 ${value === f.id ? "border-ink" : "border-line hover:border-ink/40"}`}
          >
            <input type="radio" name={legend} checked={value === f.id} onChange={() => onChange(f.id)} className="h-5 w-5 shrink-0 accent-ink" />
            <span className="min-w-0">
              <span className="block truncate text-lg" style={{ fontFamily: fontVar(f.id) }}>
                {f.label}
              </span>
              <span className="text-xs text-ink/55">{f.kind === "serif" ? "Serif" : "Sans serif"}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink/55">Shown in each font when the shop has loaded it; otherwise in the admin font.</p>
    </fieldset>
  );
}

/** A small, faithful mock of the storefront using the draft theme (inline CSS variables). */
export function ThemePreview({ config, title = "Live preview" }: { config: SiteConfig; title?: string }) {
  const t = config.theme;
  const r = cornerRadius[t.corners];
  const label: React.CSSProperties = t.uppercaseLabels ? { textTransform: "uppercase", letterSpacing: "0.12em", fontSize: 11 } : { fontSize: 13 };
  const vars = {
    "--p-ink": t.ink,
    "--p-bg": t.background,
    "--p-panel": t.panel,
    "--p-accent": t.accent,
    "--p-sale": t.sale,
    "--p-line": t.line,
  } as React.CSSProperties;
  const ann = config.announcement;
  return (
    <section aria-label={title} className="overflow-hidden rounded-[24px] border border-line bg-white">
      <p className="border-b border-line px-4 py-2 text-sm font-semibold text-ink/65">{title}</p>
      <div style={{ ...vars, background: "var(--p-bg)", color: "var(--p-ink)", fontFamily: fontVar(t.bodyFont) }}>
        {ann.enabled ? (
          <div className="px-3 py-1.5 text-center" style={{ background: ann.background, color: ann.text, ...label }}>
            {ann.messages[0] || "Announcement"}
          </div>
        ) : null}
        <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--p-line)" }}>
          {config.brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- preview of the owner's logo
            <img src={config.brand.logoUrl} alt="" style={{ height: Math.min(config.brand.logoHeight, 32) }} />
          ) : (
            <span className="font-bold" style={{ fontFamily: fontVar(t.headingFont), letterSpacing: "0.12em", textTransform: "uppercase" }}>
              {config.brand.name || "Store"}
            </span>
          )}
          <span className="flex gap-3" style={label}>
            {config.navigation.header.slice(0, 3).map((l) => (
              <span key={l.label}>{l.label}</span>
            ))}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4">
          {[
            { name: "Everyday product", price: "£14.99", was: null },
            { name: "Product on sale", price: "£27.99", was: "£34.99" },
          ].map((p) => (
            <div key={p.name}>
              <div className="relative aspect-[4/5]" style={{ background: "var(--p-panel)", borderRadius: r.card }}>
                {p.was ? (
                  <span
                    className="absolute left-2 top-2 px-2 py-0.5"
                    style={{ background: "var(--p-accent)", borderRadius: r.ui === 999 ? 999 : r.ui, ...label }}
                  >
                    Sale
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-sm" style={{ fontFamily: fontVar(t.headingFont) }}>
                {p.name}
              </p>
              <p className="text-sm font-semibold">
                <span style={{ color: p.was ? "var(--p-sale)" : undefined }}>{p.price}</span>
                {p.was ? <s className="ml-2 font-normal opacity-60">{p.was}</s> : null}
              </p>
            </div>
          ))}
        </div>
        <div className="space-y-3 px-4 pb-5">
          <p className="text-2xl font-bold" style={{ fontFamily: fontVar(t.headingFont) }}>
            New this season
          </p>
          <div className="flex flex-wrap gap-2">
            <span
              className="inline-flex items-center px-4 py-2.5 font-semibold"
              style={{ background: "var(--p-ink)", color: "var(--p-bg)", borderRadius: r.ui, ...label }}
            >
              Add to bag
            </span>
            <span className="inline-flex items-center px-4 py-2.5 font-semibold" style={{ border: "1px solid var(--p-ink)", borderRadius: r.ui, ...label }}>
              Wishlist
            </span>
          </div>
          <span className="block px-3 py-2.5 text-sm opacity-70" style={{ border: "1px solid var(--p-line)", borderRadius: r.ui === 999 ? 999 : r.ui }}>
            Search products…
          </span>
        </div>
      </div>
    </section>
  );
}
