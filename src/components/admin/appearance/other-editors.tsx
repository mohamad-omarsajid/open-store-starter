"use client";

import type { SiteConfig } from "@/config/site";
import { Field, Toggle } from "../form-kit";
import { KeywordsInput } from "../keywords-input";
import { ImageField } from "../image-field";
import { Panel, btn, input } from "../ui";
import { ColorInput, LinkListEditor, MoveButtons, TextInput, move } from "./fields";
import { PageProblems, ResetPart, useSite } from "./provider";
import { LIMITS, contrast } from "./validate";

// ------------------------------------------------------------ announcement

export function AnnouncementEditor() {
  const { draft, update, errorFor } = useSite();
  const a = draft.announcement;
  const set = (patch: Partial<SiteConfig["announcement"]>) => update((d) => ({ ...d, announcement: { ...d.announcement, ...patch } }));
  const ratio = contrast(a.text, a.background);
  return (
    <div className="space-y-6">
      <PageProblems page="announcement" />
      <Panel title="Announcement bar" action={<ResetPart part="announcement" label="Announcement bar" />}>
        <Toggle
          checked={a.enabled}
          onChange={(v) => set({ enabled: v })}
          label="Show the bar above the header"
          hint="Short messages that rotate, e.g. delivery offers."
        />
        <div className="mt-4 overflow-hidden rounded-xl" aria-label="Preview">
          <p className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-[0.12em]" style={{ background: a.background, color: a.text }}>
            {a.messages.find((m) => m.trim()) ?? "Your message"}
          </p>
        </div>
        <h3 className="mb-2 mt-5 text-sm font-semibold">Messages (shown in turn)</h3>
        {errorFor("announcement.messages") ? <p className="mb-2 text-sm font-semibold text-alert-ink">{errorFor("announcement.messages")}</p> : null}
        <ol className="space-y-2">
          {a.messages.map((m, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 rounded-2xl bg-surface p-2.5">
              <label htmlFor={`ann-${i}`} className="sr-only">
                Message {i + 1}
              </label>
              <input
                id={`ann-${i}`}
                value={m}
                maxLength={90}
                onChange={(e) => set({ messages: a.messages.map((x, j) => (j === i ? e.target.value : x)) })}
                className={`${input} min-w-0 flex-1 basis-56`}
              />
              <MoveButtons index={i} length={a.messages.length} onMove={(f, t) => set({ messages: move(a.messages, f, t) })} what={`message ${i + 1}`} />
              <button type="button" onClick={() => set({ messages: a.messages.filter((_, j) => j !== i) })} className={`${btn.small} text-alert-ink`}>
                Remove
              </button>
            </li>
          ))}
        </ol>
        {a.messages.length < LIMITS.messages ? (
          <button type="button" onClick={() => set({ messages: [...a.messages, ""] })} className={`${btn.small} mt-3`}>
            + Add message
          </button>
        ) : null}
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <ColorInput label="Background" value={a.background} onChange={(v) => set({ background: v })} field="announcement.background" />
          <ColorInput label="Text" value={a.text} onChange={(v) => set({ text: v })} field="announcement.text" />
          <Field label={`Seconds per message: ${a.intervalSeconds}`}>
            {(p) => (
              <input
                {...p}
                type="range"
                min={2}
                max={12}
                step={0.5}
                value={a.intervalSeconds}
                onChange={(e) => set({ intervalSeconds: Number(e.target.value) })}
                className="w-full accent-ink"
              />
            )}
          </Field>
        </div>
        {ratio < 4.5 ? (
          <p className="mt-3 rounded-xl bg-alert/10 px-3 py-2 text-[15px] text-alert-ink">
            Text on this background is hard to read ({ratio.toFixed(1)}:1, aim for 4.5:1).
          </p>
        ) : null}
      </Panel>
    </div>
  );
}

// ------------------------------------------------------- navigation/footer

export function NavigationEditor() {
  const { draft, update } = useSite();
  const n = draft.navigation;
  const f = draft.footer;
  const setNav = (patch: Partial<SiteConfig["navigation"]>) => update((d) => ({ ...d, navigation: { ...d.navigation, ...patch } }));
  const setFoot = (patch: Partial<SiteConfig["footer"]>) => update((d) => ({ ...d, footer: { ...d.footer, ...patch } }));

  return (
    <div className="space-y-6">
      <PageProblems page="navigation" />
      <Panel title="Header links" action={<ResetPart part="navigation" label="Navigation" />}>
        <p className="-mt-2 mb-3 text-[15px] text-ink/70">Shown in the middle of the header on wide screens.</p>
        <LinkListEditor items={n.header} onChange={(v) => setNav({ header: v })} base="navigation.header" />
      </Panel>
      <Panel title="Extra menu links">
        <p className="-mt-2 mb-3 text-[15px] text-ink/70">Shown in the slide-out menu, under the categories.</p>
        <LinkListEditor items={n.menuExtras} onChange={(v) => setNav({ menuExtras: v })} base="navigation.menuExtras" />
      </Panel>

      <Panel title="Footer" action={<ResetPart part="footer" label="Footer" />}>
        <TextInput label="About the shop" value={f.about} onChange={(v) => setFoot({ about: v })} rows={2} maxLength={300} />

        <h3 className="mb-2 mt-6 font-semibold">Perks</h3>
        <ol className="space-y-3">
          {f.perks.map((pk, i) => (
            <li key={i} className="rounded-2xl bg-surface p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <TextInput
                  label="Title"
                  value={pk.title}
                  onChange={(v) => setFoot({ perks: f.perks.map((x, j) => (j === i ? { ...x, title: v } : x)) })}
                  field={`footer.perks.${i}.title`}
                  maxLength={40}
                />
                <TextInput
                  label="Line under it"
                  value={pk.body}
                  onChange={(v) => setFoot({ perks: f.perks.map((x, j) => (j === i ? { ...x, body: v } : x)) })}
                  maxLength={60}
                />
              </div>
              <div className="mt-2 flex justify-between gap-2">
                <MoveButtons index={i} length={f.perks.length} onMove={(a, b) => setFoot({ perks: move(f.perks, a, b) })} what={`perk ${pk.title || i + 1}`} />
                <button type="button" onClick={() => setFoot({ perks: f.perks.filter((_, j) => j !== i) })} className={`${btn.small} text-alert-ink`}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
        {f.perks.length < 6 ? (
          <button type="button" onClick={() => setFoot({ perks: [...f.perks, { title: "", body: "" }] })} className={`${btn.small} mt-3`}>
            + Add perk
          </button>
        ) : null}

        <h3 className="mb-2 mt-6 font-semibold">Link columns</h3>
        <div className="space-y-4">
          {f.columns.map((col, i) => (
            <div key={i} className="rounded-2xl border-2 border-line p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 basis-48">
                  <TextInput
                    label="Column title"
                    value={col.title}
                    onChange={(v) => setFoot({ columns: f.columns.map((c, j) => (j === i ? { ...c, title: v } : c)) })}
                    field={`footer.columns.${i}.title`}
                    maxLength={40}
                  />
                </div>
                <MoveButtons
                  index={i}
                  length={f.columns.length}
                  onMove={(a, b) => setFoot({ columns: move(f.columns, a, b) })}
                  what={`column ${col.title || i + 1}`}
                />
                <button type="button" onClick={() => setFoot({ columns: f.columns.filter((_, j) => j !== i) })} className={`${btn.small} text-alert-ink`}>
                  Remove column
                </button>
              </div>
              <div className="mt-3">
                <LinkListEditor
                  items={col.links}
                  onChange={(v) => setFoot({ columns: f.columns.map((c, j) => (j === i ? { ...c, links: v } : c)) })}
                  base={`footer.columns.${i}.links`}
                />
              </div>
            </div>
          ))}
        </div>
        {f.columns.length < LIMITS.columns ? (
          <button type="button" onClick={() => setFoot({ columns: [...f.columns, { title: "", links: [] }] })} className={`${btn.small} mt-3`}>
            + Add column
          </button>
        ) : null}

        <h3 className="mb-2 mt-6 font-semibold">Social links</h3>
        <LinkListEditor items={f.social} onChange={(v) => setFoot({ social: v })} base="footer.social" addLabel="Add social link" />

        <div className="mt-6 space-y-4">
          <Toggle checked={f.showNewsletter} onChange={(v) => setFoot({ showNewsletter: v })} label="Show the newsletter sign-up" />
          {f.showNewsletter ? (
            <TextInput label="Newsletter heading" value={f.newsletterTitle} onChange={(v) => setFoot({ newsletterTitle: v })} maxLength={80} />
          ) : null}
          <TextInput label="Copyright line" value={f.copyright} onChange={(v) => setFoot({ copyright: v })} maxLength={200} />
        </div>
      </Panel>
    </div>
  );
}

// -------------------------------------------------------------------- SEO

export function SeoEditor() {
  const { draft, update, errorFor } = useSite();
  const s = draft.seo;
  const c = draft.copy;
  const setSeo = (patch: Partial<SiteConfig["seo"]>) => update((d) => ({ ...d, seo: { ...d.seo, ...patch } }));
  const setCopy = (patch: Partial<SiteConfig["copy"]>) => update((d) => ({ ...d, copy: { ...d.copy, ...patch } }));
  const name = draft.brand.name || "Store";
  // What Google shows for the home page, and for any other page (e.g. a category called "Shoes").
  const homeShown = s.homeTitle.trim() || name;
  const otherShown = s.appendStoreName ? `Shoes | ${name}` : "Shoes";
  const descLen = s.description.length;

  return (
    <div className="space-y-6">
      <PageProblems page="seo" />
      <Panel title="Search engines and sharing" action={<ResetPart part="seo" label="SEO" />}>
        <div className="rounded-2xl border border-line p-4" aria-label="Google preview">
          <p className="text-xs text-ink/55">Preview in Google: your home page</p>
          <p className="mt-1 truncate text-lg leading-snug text-[#1a0dab]">{homeShown.length > 60 ? `${homeShown.slice(0, 59)}…` : homeShown}</p>
          <p className="line-clamp-2 text-sm text-[#4d5156]">
            {s.description.length > 160 ? `${s.description.slice(0, 159)}…` : s.description || "Add a description so Google doesn't pick random text."}
          </p>
        </div>
        <div className="mt-4 grid gap-5">
          <TextInput
            label="Home page title"
            value={s.homeTitle}
            onChange={(v) => setSeo({ homeTitle: v })}
            field="seo.homeTitle"
            maxLength={90}
            placeholder={name}
            hint={`Leave empty to use the store name. ${homeShown.length}/60 characters; Google cuts longer titles.`}
          />
          <Toggle
            checked={s.appendStoreName}
            onChange={(v) => setSeo({ appendStoreName: v })}
            label="Add the store name after page titles"
            hint={`For example a page called “Shoes” shows as “${otherShown}” in Google and the browser tab.`}
          />
          <TextInput
            label="Description"
            value={s.description}
            onChange={(v) => setSeo({ description: v })}
            rows={3}
            maxLength={300}
            hint={
              <span className={descLen > 160 ? "font-semibold text-alert-ink" : undefined}>
                {descLen}/160 characters{descLen > 160 ? ": Google will cut it off" : ""}. Also used for pages that don&apos;t have their own.
              </span>
            }
          />
          <KeywordsInput value={s.keywords} onChange={(v) => setSeo({ keywords: v })} />
          <ImageField
            label="Share image"
            value={s.shareImage}
            onChange={(v) => setSeo({ shareImage: v })}
            error={errorFor("seo.shareImage")}
            previewClass="aspect-[1200/630] max-w-md"
            hint="Shown when the shop is shared on social media or chat. 1200 × 630 works best."
          />
        </div>
      </Panel>
      <Panel title="Short texts" action={<ResetPart part="copy" label="Short texts" />}>
        <div className="grid gap-4">
          <TextInput
            label="Delivery note"
            value={c.deliveryNote}
            onChange={(v) => setCopy({ deliveryNote: v })}
            maxLength={140}
            hint="Shown near the Add to bag button."
          />
          <TextInput label="Returns note" value={c.returnsNote} onChange={(v) => setCopy({ returnsNote: v })} maxLength={140} />
          <TextInput label="Empty bag message" value={c.emptyBag} onChange={(v) => setCopy({ emptyBag: v })} maxLength={80} />
          <TextInput
            label="Search box hint"
            value={c.searchPlaceholder}
            onChange={(v) => setCopy({ searchPlaceholder: v })}
            maxLength={60}
            hint="The grey text inside the search box before someone types."
          />
          <TextInput
            label="“All products” title"
            value={c.allProductsTitle}
            onChange={(v) => setCopy({ allProductsTitle: v })}
            field="copy.allProductsTitle"
            maxLength={60}
            hint="Heading of the shop page when no filter is chosen."
          />
          <TextInput
            label="Add-to-bag button"
            value={c.addToBag}
            onChange={(v) => setCopy({ addToBag: v })}
            field="copy.addToBag"
            maxLength={30}
            hint="e.g. Add to bag, Add to cart, Buy."
          />
        </div>
      </Panel>
    </div>
  );
}
