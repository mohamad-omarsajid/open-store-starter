"use client";

import { ImageField } from "../image-field";
import { Panel } from "../ui";
import { TextInput } from "./fields";
import { PageProblems, ResetPart, useSite } from "./provider";

export function BrandEditor() {
  const { draft, update, errorFor } = useSite();
  const b = draft.brand;
  const set = (patch: Partial<typeof b>) => update((d) => ({ ...d, brand: { ...d.brand, ...patch } }));

  return (
    <div className="space-y-6">
      <PageProblems page="brand" />
      <Panel title="Name and logo" action={<ResetPart part="brand" label="Brand" />}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Store name" value={b.name} onChange={(v) => set({ name: v })} field="brand.name" maxLength={60} hint="One name everywhere: the header (when there is no logo), order emails and invoices. Settings → General shows the same name." />
          <TextInput label="Tagline" value={b.tagline} onChange={(v) => set({ tagline: v })} maxLength={140} hint="A short line about the shop." />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <ImageField
            label="Logo"
            value={b.logoUrl}
            onChange={(v) => set({ logoUrl: v })}
            error={errorFor("brand.logoUrl")}
            previewClass="h-28"
            hint="A wide PNG or WebP with a transparent background works best (SVG and GIF can't be uploaded). Without a logo the header shows the store name."
          />
          <div>
            <label htmlFor="logo-h" className="mb-1 block text-sm font-semibold">
              Logo height: {b.logoHeight}px
            </label>
            <input
              id="logo-h"
              type="range"
              min={16}
              max={64}
              step={1}
              value={b.logoHeight}
              onChange={(e) => set({ logoHeight: Number(e.target.value) })}
              className="w-full accent-ink"
            />
            <p className="mb-2 mt-4 text-sm font-semibold">Header preview</p>
            <div className="flex h-20 items-center justify-between rounded-2xl border border-line bg-white px-4" aria-label="Header preview">
              {b.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- the owner's logo URL, previewed as-is
                <img src={b.logoUrl} alt={`${b.name} logo`} style={{ height: b.logoHeight }} className="w-auto max-w-[60%] object-contain" />
              ) : (
                <span className="truncate text-[1.35rem] font-bold uppercase tracking-[0.12em]" style={{ fontSize: Math.max(16, b.logoHeight * 0.8) }}>
                  {b.name || "Store name"}
                </span>
              )}
              <span className="flex gap-3 text-ink/60" aria-hidden>
                <span className="h-5 w-5 rounded-full border-2 border-current" />
                <span className="h-5 w-5 rounded-sm border-2 border-current" />
              </span>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Favicon">
        <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <ImageField
            label="Browser tab icon"
            value={b.faviconUrl}
            onChange={(v) => set({ faviconUrl: v })}
            error={errorFor("brand.faviconUrl")}
            previewClass="h-24 w-24"
            hint="A square PNG, at least 64 × 64."
          />
          <div aria-hidden className="flex items-center gap-2 rounded-t-xl border border-b-0 border-line bg-surface px-3 py-2 text-sm">
            {b.faviconUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- favicon preview
              <img src={b.faviconUrl} alt="" className="h-4 w-4" />
            ) : (
              <span className="h-4 w-4 rounded-sm bg-ink" />
            )}
            <span className="max-w-40 truncate">{b.name || "Store"}</span>
          </div>
        </div>
      </Panel>
    </div>
  );
}
