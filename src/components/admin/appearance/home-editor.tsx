"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { sectionTypes, siteDefaults, type HeroSlide, type HomeSection, type SiteConfig } from "@/config/site";
import { ConfirmButton } from "../confirm";
import { Field, Toggle } from "../form-kit";
import { ImageField } from "../image-field";
import { Panel, btn, input } from "../ui";
import { TaxonomyEditor } from "../taxonomy-editor";
import { MoveButtons, TextInput, move } from "./fields";
import { SectionResizer, SizeEditor } from "./section-sizer";
import { PageProblems, ResetPart, useSite } from "./provider";
import { LIMITS, newId } from "./validate";
import { sized } from "@/lib/image-loader";

/** Videos offered in the menu besides "your own link" (none ship with the store). */
const builtInVideos: { src: string; poster: string; label: string }[] = [];

const typeLabel = (t: HomeSection["type"]) => sectionTypes.find((s) => s.type === t)?.label ?? t;
const typeNote = (t: HomeSection["type"]) => sectionTypes.find((s) => s.type === t)?.note ?? "";
/** Only a finished video link plays in the preview (not every half-typed URL while typing). */
const playableVideo = (v: string) => /^(https:\/\/[^\s]+|\/[^\s]+)\.(mp4|webm)(\?[^\s]*)?$/i.test(v);
const builtIn = new Set(siteDefaults.homepage.map((s) => s.id));
const duplicable: HomeSection["type"][] = ["banner", "text", "newIn", "sale", "bestsellers", "featured"];
const productRows: HomeSection["type"][] = ["newIn", "sale", "bestsellers", "featured", "recentlyViewed"];

function blankSection(type: HomeSection["type"]): HomeSection {
  const base = siteDefaults.homepage.find((s) => s.type === type);
  return {
    id: newId(type),
    type,
    enabled: true,
    title: base?.title ?? typeLabel(type),
    eyebrow: "",
    body: "",
    image: null,
    imageAlt: "",
    ctaLabel: "",
    ctaHref: "",
    imageSide: "left",
    limit: base?.limit ?? 8,
    width: 0,
    height: 0,
    spaceAbove: -1,
  };
}

export function HomeEditor() {
  const { draft, update } = useSite();
  const [open, setOpen] = useState<string | null>(null);
  /** The section whose size panel is open (separate from its Edit panel). */
  const [sizing, setSizing] = useState<string | null>(null);
  const [adding, setAdding] = useState<HomeSection["type"] | "">("");
  const list = draft.homepage;
  const setList = (fn: (l: HomeSection[]) => HomeSection[]) => update((d) => ({ ...d, homepage: fn(d.homepage) }));
  const setSection = useCallback(
    (id: string, patch: Partial<HomeSection>) => update((d) => ({ ...d, homepage: d.homepage.map((s) => (s.id === id ? { ...s, ...patch } : s)) })),
    [update],
  );
  const hasHero = list.some((s) => s.type === "hero");

  return (
    <div className="space-y-6">
      <PageProblems page="home" />
      <Panel title="Sections, top to bottom" action={<ResetPart part="homepage" label="Home page sections" />}>
        <p className="-mt-2 mb-4 text-[15px] text-ink/70">
          Switch sections on or off, change their order, or open one to edit it. Built-in sections can be hidden but not deleted.
        </p>
        <ol className="space-y-3">
          {list.map((s, i) => {
            const isOpen = open === s.id;
            const isSizing = sizing === s.id;
            return (
              <li
                key={s.id}
                id={`section-${s.id}`}
                className={`scroll-mt-4 rounded-2xl border-2 ${isOpen || isSizing ? "border-ink" : "border-line"} bg-white`}
              >
                <div className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
                  <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface text-sm font-bold">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold ${s.enabled ? "" : "text-ink/45 line-through"}`}>{s.title || typeLabel(s.type)}</p>
                    <p className="text-sm text-ink/60">
                      {typeLabel(s.type)}
                      {s.type === "hero" ? ` · ${draft.hero.slides.length} slides` : productRows.includes(s.type) ? ` · up to ${s.limit} products` : ""}
                      {s.enabled ? "" : " · hidden"}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={s.enabled}
                      onChange={(e) => setSection(s.id, { enabled: e.target.checked })}
                      className="h-5 w-5 accent-ink"
                    />
                    Show
                  </label>
                  <MoveButtons index={i} length={list.length} onMove={(f, t) => setList((l) => move(l, f, t))} what={s.title || typeLabel(s.type)} />
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      setOpen(isOpen ? null : s.id);
                      setSizing(null);
                    }}
                    className={btn.small}
                  >
                    {isOpen ? "Close" : "Edit"}
                  </button>
                  <button
                    type="button"
                    aria-expanded={isSizing}
                    onClick={() => {
                      setSizing(isSizing ? null : s.id);
                      setOpen(null);
                    }}
                    className={btn.small}
                  >
                    {isSizing ? "Close size" : "Edit size"}
                  </button>
                </div>
                {isSizing ? (
                  <div className="animate-fade border-t border-line p-3 sm:p-4">
                    <SizeEditor
                      s={s}
                      photo={s.type === "hero" ? (draft.hero.slides[0]?.image ?? null) : s.type === "banner" ? s.image : null}
                      set={(patch) => setSection(s.id, patch)}
                    />
                  </div>
                ) : null}
                {isOpen ? (
                  <div className="animate-fade border-t border-line p-3 sm:p-4">
                    <SectionForm s={s} index={i} set={(patch) => setSection(s.id, patch)} />
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                      {duplicable.includes(s.type) && list.length < LIMITS.sections ? (
                        <button
                          type="button"
                          onClick={() => {
                            const copy = { ...structuredClone(s), id: newId(s.type), title: s.title ? `${s.title} (copy)` : s.title };
                            setList((l) => [...l.slice(0, i + 1), copy, ...l.slice(i + 1)]);
                            setOpen(copy.id);
                          }}
                          className={btn.small}
                        >
                          Duplicate
                        </button>
                      ) : null}
                      {!builtIn.has(s.id) ? (
                        <ConfirmButton
                          label="Delete section"
                          title={`Delete “${s.title || typeLabel(s.type)}”?`}
                          body={<p>It is removed from the home page draft. Nothing changes on the shop until you press Save.</p>}
                          confirmLabel="Delete section"
                          onConfirm={() => setList((l) => l.filter((x) => x.id !== s.id))}
                          className={`${btn.small} text-alert-ink`}
                        />
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!adding) return;
            const s = blankSection(adding);
            setList((l) => [...l, s]);
            setOpen(s.id);
            setAdding("");
          }}
        >
          <div className="min-w-0 flex-1 basis-60">
            <label htmlFor="add-section" className="mb-1 block text-sm font-semibold">
              Add section
            </label>
            <select id="add-section" value={adding} onChange={(e) => setAdding(e.target.value as HomeSection["type"])} className={input}>
              <option value="">Choose a type…</option>
              {sectionTypes
                .filter((t) => t.type !== "hero" || !hasHero)
                .map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.label}: {t.note}
                  </option>
                ))}
            </select>
          </div>
          <button type="submit" disabled={!adding || list.length >= LIMITS.sections} className={btn.primary}>
            Add to the bottom
          </button>
          {list.length >= LIMITS.sections ? <p className="w-full text-sm text-ink/60">The home page can have up to {LIMITS.sections} sections.</p> : null}
        </form>
      </Panel>
    </div>
  );
}

function SectionForm({ s, index, set }: { s: HomeSection; index: number; set: (patch: Partial<HomeSection>) => void }) {
  const { errorFor, catalog } = useSite();
  const f = (k: string) => `home.${index}.${k}`;
  if (s.type === "hero")
    return (
      <div className="space-y-5">
        <TextInput
          label="Name in this list"
          value={s.title}
          onChange={(v) => set({ title: v })}
          maxLength={80}
          placeholder="Hero slider"
          hint="Only shown here, to tell sections apart. Each slide has its own title below."
        />
        <HeroForm />
      </div>
    );
  if (s.type === "categories" || s.type === "departments") {
    const cats = s.type === "categories";
    return (
      <div className="space-y-4">
        <TextInput
          label="Section title"
          value={s.title}
          onChange={(v) => set({ title: v })}
          maxLength={80}
          hint="Saved with the rest of the page (Save at the bottom)."
        />
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Tiles: one per {cats ? "category" : "department"}, in this order</h3>
            <Link href={cats ? "/admin/categories?new=1" : "/admin/departments?new=1"} className={btn.small}>
              + Add {cats ? "category" : "department"}
            </Link>
          </div>
          <p className="mb-3 rounded-xl bg-accent-soft px-3 py-2 text-sm">
            Tile names, photos and order are part of your catalogue, so each one saves straight away with its own Save button (and &ldquo;Save order&rdquo;),
            not with the page&apos;s Save.
          </p>
          <TaxonomyEditor
            kind={cats ? "category" : "audience"}
            noun={cats ? "category" : "department"}
            items={cats ? catalog.categories : catalog.departments}
            startNew={false}
          />
        </div>
      </div>
    );
  }
  if (productRows.includes(s.type))
    return (
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <TextInput
          label="Section title"
          value={s.title}
          onChange={(v) => set({ title: v })}
          maxLength={80}
          hint={
            s.type === "featured" ? (
              <>
                {typeNote(s.type)}.{" "}
                <Link href="/admin/products" className="rounded font-semibold underline underline-offset-4">
                  Choose products
                </Link>
              </>
            ) : (
              typeNote(s.type)
            )
          }
        />
        <Field label="How many products">
          {(a) => (
            <select {...a} value={s.limit} onChange={(e) => set({ limit: Number(e.target.value) })} className={input}>
              {[4, 8, 12, 16].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
    );
  if (s.type === "text")
    return (
      <div className="space-y-4">
        <TextInput label="Section title" value={s.title} onChange={(v) => set({ title: v })} maxLength={80} />
        <TextInput label="Text" value={s.body} onChange={(v) => set({ body: v })} field={f("body")} rows={4} maxLength={600} />
      </div>
    );
  // banner
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-4">
        <TextInput label="Small line above the title" value={s.eyebrow} onChange={(v) => set({ eyebrow: v })} maxLength={60} />
        <TextInput label="Title" value={s.title} onChange={(v) => set({ title: v })} field={f("title")} maxLength={100} />
        <TextInput label="Text" value={s.body} onChange={(v) => set({ body: v })} rows={3} maxLength={400} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Button label" value={s.ctaLabel} onChange={(v) => set({ ctaLabel: v })} maxLength={40} />
          <TextInput
            label="Button link"
            value={s.ctaHref}
            onChange={(v) => set({ ctaHref: v })}
            field={f("ctaHref")}
            maxLength={300}
            placeholder="/shop?cat=your-category"
          />
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Photo on the</legend>
          <div className="flex gap-5 text-[15px]">
            {(["left", "right"] as const).map((side) => (
              <label key={side} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`side-${s.id}`}
                  checked={s.imageSide === side}
                  onChange={() => set({ imageSide: side })}
                  className="h-5 w-5 accent-ink"
                />
                {side === "left" ? "Left" : "Right"}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="space-y-4">
        <ImageField label="Photo" value={s.image} onChange={(v) => set({ image: v })} error={errorFor(f("image"))} previewClass="aspect-[4/5] max-w-xs" />
        <TextInput label="Alt text (what the photo shows)" value={s.imageAlt} onChange={(v) => set({ imageAlt: v })} field={f("imageAlt")} maxLength={200} />
      </div>
    </div>
  );
}

function HeroForm() {
  const { draft, update, errorFor } = useSite();
  const h = draft.hero;
  const setHero = (patch: Partial<SiteConfig["hero"]>) => update((d) => ({ ...d, hero: { ...d.hero, ...patch } }));
  // Reads the latest draft (not this render's copy), so quick edits never overwrite each other.
  const setSlide = (id: string, patch: Partial<HeroSlide>) =>
    update((d) => ({ ...d, hero: { ...d.hero, slides: d.hero.slides.map((x) => (x.id === id ? { ...x, ...patch } : x)) } }));
  const [open, setOpen] = useState<string | null>(h.slides[0]?.id ?? null);
  // The hero section's size (the same one the layout preview and Size fields change).
  const heroSection = draft.homepage.find((x) => x.type === "hero");
  const setHeroSize = (patch: Partial<HomeSection>) => update((d) => ({ ...d, homepage: d.homepage.map((x) => (x.type === "hero" ? { ...x, ...patch } : x)) }));

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Toggle
          checked={h.autoplay}
          onChange={(v) => setHero({ autoplay: v })}
          label="Move to the next slide by itself"
          hint="Pauses when a shopper hovers or prefers reduced motion."
        />
        <Field label={`Seconds per slide: ${h.intervalSeconds}`}>
          {(a) => (
            <input
              {...a}
              type="range"
              min={3}
              max={15}
              step={0.5}
              disabled={!h.autoplay}
              value={h.intervalSeconds}
              onChange={(e) => setHero({ intervalSeconds: Number(e.target.value) })}
              className="w-full accent-ink"
            />
          )}
        </Field>
      </div>
      {errorFor("hero.slides") ? <p className="font-semibold text-alert-ink">{errorFor("hero.slides")}</p> : null}
      <ol className="space-y-3">
        {h.slides.map((sl, i) => (
          <li key={sl.id} className="rounded-2xl bg-surface">
            <div className="flex flex-wrap items-center gap-3 p-3">
              {sl.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- slide thumbnail
                <img src={sized(sl.image, 160)} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" style={{ objectPosition: sl.focus }} />
              ) : (
                <span className="h-12 w-20 shrink-0 rounded-lg bg-line" aria-hidden />
              )}
              <p className="min-w-0 flex-1 font-semibold">
                Slide {i + 1}: {sl.title || "(no title)"}
              </p>
              <MoveButtons index={i} length={h.slides.length} onMove={(f, t) => setHero({ slides: move(h.slides, f, t) })} what={`slide ${i + 1}`} />
              <button type="button" aria-expanded={open === sl.id} onClick={() => setOpen(open === sl.id ? null : sl.id)} className={btn.small}>
                {open === sl.id ? "Close" : "Edit"}
              </button>
              <ConfirmButton
                label="Remove"
                title={`Remove slide ${i + 1}?`}
                body={<p>“{sl.title || "Untitled"}” leaves the hero in this draft. Nothing changes on the shop until you press Save.</p>}
                confirmLabel="Remove slide"
                onConfirm={() => setHero({ slides: h.slides.filter((x) => x.id !== sl.id) })}
                className={`${btn.small} text-alert-ink`}
              />
            </div>
            {open === sl.id ? (
              <div className="animate-fade grid gap-5 border-t border-line p-3 lg:grid-cols-2">
                <div className="space-y-4">
                  <ImageField
                    label="Photo (wide screens)"
                    value={sl.image || null}
                    onChange={(v) => setSlide(sl.id, { image: v ?? "" })}
                    error={errorFor(`hero.${i}.image`)}
                    objectPosition={sl.focus}
                    onPickFocus={(pos) => setSlide(sl.id, { focus: pos })}
                    hint={`Click the photo to set what stays in view when it's cropped (now ${sl.focus}).`}
                  />
                  <ImageField
                    label="Photo for phones (optional)"
                    value={sl.imagePhone}
                    onChange={(v) => setSlide(sl.id, { imagePhone: v })}
                    error={errorFor(`hero.${i}.imagePhone`)}
                    previewClass="aspect-[3/4] max-w-[220px]"
                    objectPosition={sl.focusPhone}
                    onPickFocus={(pos) => setSlide(sl.id, { focusPhone: pos })}
                    hint={sl.imagePhone ? `Focus on phones: ${sl.focusPhone}.` : "Without one, phones show the main photo."}
                  />
                  <Field
                    label="Motion video (optional)"
                    error={errorFor(`hero.${i}.video`)}
                    hint="Plays silently on a loop over the photo. People who prefer less motion, or are on data saver, see the photo instead, so use the video's first frame as the photo."
                  >
                    {(a) => (
                      <select
                        {...a}
                        className={input}
                        value={!sl.video ? "" : builtInVideos.some((b) => b.src === sl.video) ? sl.video : "custom"}
                        onChange={(e) => {
                          const v = e.target.value;
                          const b = builtInVideos.find((x) => x.src === v);
                          if (b) setSlide(sl.id, { video: b.src, image: b.poster });
                          else setSlide(sl.id, { video: v === "custom" ? "https://" : "" });
                        }}
                      >
                        <option value="">None (photo only)</option>
                        {builtInVideos.map((b) => (
                          <option key={b.src} value={b.src}>
                            {b.label}
                          </option>
                        ))}
                        <option value="custom">My own video link…</option>
                      </select>
                    )}
                  </Field>
                  {sl.video && !builtInVideos.some((b) => b.src === sl.video) ? (
                    <TextInput
                      label="Video link (.mp4 or .webm, starting https://)"
                      value={sl.video}
                      onChange={(v) => setSlide(sl.id, { video: v.trim() })}
                      field={`hero.${i}.video`}
                      maxLength={600}
                      hint="Keep it short (5–10 seconds) and small (under 3 MB). Upload it to your file or video hosting and paste the direct link."
                    />
                  ) : null}
                </div>
                <div className="space-y-4">
                  <TextInput
                    label="Alt text (what the photo shows)"
                    value={sl.alt}
                    onChange={(v) => setSlide(sl.id, { alt: v })}
                    field={`hero.${i}.alt`}
                    maxLength={200}
                  />
                  <TextInput label="Title" value={sl.title} onChange={(v) => setSlide(sl.id, { title: v })} maxLength={60} />
                  <TextInput label="Subtitle" value={sl.subtitle} onChange={(v) => setSlide(sl.id, { subtitle: v })} maxLength={120} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextInput label="Button label" value={sl.ctaLabel} onChange={(v) => setSlide(sl.id, { ctaLabel: v })} maxLength={40} />
                    <TextInput
                      label="Button link"
                      value={sl.ctaHref}
                      onChange={(v) => setSlide(sl.id, { ctaHref: v })}
                      field={`hero.${i}.ctaHref`}
                      maxLength={300}
                    />
                  </div>
                  <fieldset>
                    <legend className="mb-1 text-sm font-semibold">Text colour over the photo</legend>
                    <div className="flex gap-5 text-[15px]">
                      {(["light", "dark"] as const).map((c) => (
                        <label key={c} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`tc-${sl.id}`}
                            checked={sl.textColor === c}
                            onChange={() => setSlide(sl.id, { textColor: c })}
                            className="h-5 w-5 accent-ink"
                          />
                          {c === "light" ? "White (for dark photos)" : "Black (for light photos)"}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {sl.image && heroSection ? (
                    <div>
                      <p className="mb-1 text-sm font-semibold">Hero size</p>
                      <p className="mb-2 text-sm text-ink/60">
                        Drag the left or right edge to change the width and the bottom edge to change the height. Double-click an edge to go back to normal.
                      </p>
                      <SectionResizer s={heroSection} set={setHeroSize}>
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element -- slide preview */}
                          <img src={sized(sl.image, 1080)} alt="" className="h-full w-full object-cover" style={{ objectPosition: sl.focus }} />
                          {playableVideo(sl.video) ? (
                            <video
                              src={sl.video}
                              muted
                              loop
                              playsInline
                              autoPlay
                              preload="metadata"
                              aria-hidden
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          ) : null}
                          <div
                            className={`absolute inset-x-0 bottom-0 p-3 ${sl.textColor === "light" ? "bg-gradient-to-t from-black/50 text-white" : "bg-gradient-to-t from-white/60 text-black"}`}
                          >
                            <p className="text-lg font-bold">{sl.title}</p>
                            <p className="text-sm">{sl.subtitle}</p>
                          </div>
                        </>
                      </SectionResizer>
                    </div>
                  ) : sl.image ? (
                    <div className="relative aspect-[16/9] overflow-hidden rounded-xl" aria-label="Slide preview">
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element -- slide preview */}
                        <img src={sized(sl.image, 640)} alt="" className="h-full w-full object-cover" style={{ objectPosition: sl.focus }} />
                        {playableVideo(sl.video) ? (
                          <video
                            src={sl.video}
                            muted
                            loop
                            playsInline
                            autoPlay
                            preload="metadata"
                            aria-hidden
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        ) : null}
                        <div
                          className={`absolute inset-x-0 bottom-0 p-3 ${sl.textColor === "light" ? "bg-gradient-to-t from-black/50 text-white" : "bg-gradient-to-t from-white/60 text-black"}`}
                        >
                          <p className="text-lg font-bold">{sl.title}</p>
                          <p className="text-sm">{sl.subtitle}</p>
                        </div>
                      </>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      <button
        type="button"
        disabled={h.slides.length >= LIMITS.slides}
        onClick={() => {
          const s: HeroSlide = {
            id: newId("slide"),
            image: "",
            video: "",
            imagePhone: null,
            alt: "",
            title: "",
            subtitle: "",
            ctaLabel: "Shop now",
            ctaHref: "/shop",
            focus: "50% 50%",
            focusPhone: "50% 50%",
            textColor: "light",
          };
          setHero({ slides: [...h.slides, s] });
          setOpen(s.id);
        }}
        className={btn.small}
      >
        + Add slide
      </button>
      {h.slides.length >= LIMITS.slides ? <p className="text-sm text-ink/60">Up to {LIMITS.slides} slides.</p> : null}
      <div>
        <ResetPart part="hero" label="Hero slides" />
      </div>
    </div>
  );
}
