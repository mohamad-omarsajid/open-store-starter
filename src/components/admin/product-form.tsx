"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmButton } from "./confirm";
import { Field, Notice, SubmitFeedback, Toggle, useAdminSubmit, useUnsavedGuard } from "./form-kit";
import { KeywordsInput } from "./keywords-input";
import { ImageField } from "./image-field";
import { submitArchiveProduct, submitProduct } from "./submit";
import { Icon, Panel, btn, input } from "./ui";
import { fromPounds, money, toPounds } from "./format";

type VariantIn = {
  id: string;
  label: string;
  sku: string;
  price: number;
  compareAt: number | null;
  stock: number;
  lowStockThreshold: number;
  weightGrams: number;
};
type Initial = {
  id: string;
  name: string;
  slug: string;
  brand: string;
  category: string;
  summary: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  status: "draft" | "active" | "archived";
  featured: boolean;
  optionName: string;
  photo: string | null;
  photoAlt: string;
  images: { url: string; alt: string; publicId: string | null; width: number | null; height: number | null }[];
  art: { kind: string; color: string; accent: string; panel: string; photo?: string; photoAlt?: string; photo2?: string } | null;
  variants: VariantIn[];
};

type VariantDraft = { key: string; id: string; label: string; sku: string; price: string; compareAt: string; stock: string; low: string; weightGrams: number };

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TITLE_MAX = 60;
const DESC_MAX = 160;

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

export function ProductForm({ initial, categories, storeName }: { initial: Initial; categories: { id: string; label: string }[]; storeName: string }) {
  const [f, setF] = useState({
    name: initial.name,
    slug: initial.slug,
    brand: initial.brand,
    category: initial.category,
    summary: initial.summary,
    description: initial.description,
    seoTitle: initial.seoTitle,
    seoDescription: initial.seoDescription,
    seoKeywords: initial.seoKeywords,
    featured: initial.featured,
    status: initial.status,
    optionName: initial.optionName === "Option" ? "" : initial.optionName,
  });
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    initial.variants.map((v, i) => ({
      key: v.id || `new-${i}`,
      id: v.id,
      label: v.label,
      sku: v.sku,
      price: toPounds(v.price),
      compareAt: v.compareAt ? toPounds(v.compareAt) : "",
      stock: String(v.stock),
      low: String(v.lowStockThreshold),
      weightGrams: v.weightGrams,
    })),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const startPhoto = initial.images[0]?.url ?? initial.photo;
  const [photo, setPhoto] = useState<string | null>(startPhoto);
  const [alt, setAlt] = useState(initial.images[0]?.alt ?? initial.photoAlt);
  const startPhoto2 = initial.art?.photo2 ?? null;
  const [photo2, setPhoto2] = useState<string | null>(startPhoto2);
  const save = useAdminSubmit(submitProduct);
  const archive = useAdminSubmit(submitArchiveProduct);
  const isNew = !initial.id;

  // Unsaved-changes guard: compare with what was loaded.
  const [snapshot] = useState(() => JSON.stringify({ f, variants, photo: startPhoto, alt, photo2: startPhoto2 }));
  const dirty = JSON.stringify({ f, variants, photo, alt, photo2 }) !== snapshot && save.state.kind !== "done";
  useUnsavedGuard(dirty);

  /** What one choice is called in this form ("Size", "Colour"...); "Option" when left empty. */
  const optLabel = f.optionName.trim() || "Option";
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const setV = (key: string, k: keyof VariantDraft, v: string) => setVariants((list) => list.map((x) => (x.key === key ? { ...x, [k]: v } : x)));

  const title = f.seoTitle.trim() || `${f.name} | ${storeName}`;
  const desc = f.seoDescription.trim() || f.summary;

  function validate() {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Give the product a name.";
    if (!SLUG.test(f.slug)) e.slug = "Use lowercase letters, numbers and single hyphens, e.g. classic-product-blue.";
    if (f.seoTitle.length > 70) e.seoTitle = "Keep it under 70 characters or Google will cut it off.";
    if (f.seoDescription.length > 200) e.seoDescription = "Keep it under 200 characters.";
    if (!variants.length) e.variants = "A product needs at least one variant.";
    if (photo && !alt.trim()) e.alt = "Describe the photo; screen readers need it.";
    const skus = new Map<string, number>();
    variants.forEach((v) => skus.set(v.sku.trim().toLowerCase(), (skus.get(v.sku.trim().toLowerCase()) ?? 0) + 1));
    for (const v of variants) {
      if (!v.label.trim()) e[`${v.key}.label`] = "Required";
      if (!v.sku.trim()) e[`${v.key}.sku`] = "Required";
      else if ((skus.get(v.sku.trim().toLowerCase()) ?? 0) > 1) e[`${v.key}.sku`] = "Used twice";
      const price = fromPounds(v.price);
      if (price === null) e[`${v.key}.price`] = "e.g. 24.99";
      if (v.compareAt.trim()) {
        const c = fromPounds(v.compareAt);
        if (c === null) e[`${v.key}.compareAt`] = "e.g. 29.99";
        else if (price !== null && c <= price) e[`${v.key}.compareAt`] = "Must be above the price";
      }
      if (!/^\d+$/.test(v.stock.trim())) e[`${v.key}.stock`] = "Whole number";
      if (!/^\d+$/.test(v.low.trim())) e[`${v.key}.low`] = "Whole number";
    }
    return e;
  }

  function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!isNew && archive.needsCode) return void archive.run({ id: initial.id, archive: initial.status !== "archived" });
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      save.reset();
      return;
    }
    save.run({
      id: initial.id,
      ...f,
      optionName: f.optionName.trim() || "Option",
      ...photoPayload(),
      name: f.name.trim(),
      variants: variants.map((v) => ({
        id: v.id,
        label: v.label.trim(),
        sku: v.sku.trim(),
        price: fromPounds(v.price)!,
        compareAt: v.compareAt.trim() ? fromPounds(v.compareAt) : null,
        stock: Number(v.stock),
        lowStockThreshold: Number(v.low),
        weightGrams: v.weightGrams,
      })),
    });
  }

  /**
   * Photo and alt text. A changed photo (or any product with image rows) sends
   * `images` (it replaces the rows; images[0] also sets the art photo). A product
   * that only has an art photo sends `art` with the edited alt text.
   */
  function photoPayload(): { images?: Initial["images"]; art?: Initial["art"] } {
    const base = mainPhotoPayload();
    if (photo2 === startPhoto2) return base;
    // The hover photo lives in art, so send the whole art (it then also carries the main photo).
    const art = { ...(initial.art ?? { kind: "box", color: "#0E1F1A", accent: "#FF6B3D", panel: "#EEEEEE" }) };
    delete art.photo2;
    if (photo) Object.assign(art, { photo, photoAlt: alt.trim() });
    else {
      delete art.photo;
      delete art.photoAlt;
    }
    if (photo2) art.photo2 = photo2;
    return { ...base, art };
  }

  function mainPhotoPayload(): { images?: Initial["images"]; art?: Initial["art"] } {
    const changed = photo !== startPhoto;
    if (!changed && !initial.images.length && initial.art?.photo) return { art: { ...initial.art, photoAlt: alt.trim() } };
    if (!changed && !initial.images.length) return {};
    if (!photo) return { images: [] };
    const first = initial.images[0]?.url === photo ? initial.images[0] : { url: photo, alt: "", publicId: null, width: null, height: null };
    return { images: [{ ...first, alt: alt.trim() }, ...initial.images.slice(1).filter((im) => im.url !== photo)] };
  }

  const errCount = Object.keys(errors).length;
  const prices = variants.map((v) => fromPounds(v.price)).filter((n): n is number => n !== null);
  const stock = variants.reduce((n, v) => n + (Number(v.stock) || 0), 0);
  const soldOut = variants.filter((v) => Number(v.stock) === 0).length;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <Panel title="Basics">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" error={errors.name} className="sm:col-span-2">
              {(a) => (
                <input
                  {...a}
                  value={f.name}
                  onChange={(e) => {
                    const v = e.target.value;
                    // New products: the web address follows the name until edited by hand.
                    setF((x) => ({ ...x, name: v, slug: isNew && (x.slug === "" || x.slug === slugify(x.name)) ? slugify(v) : x.slug }));
                  }}
                  maxLength={120}
                  className={input}
                />
              )}
            </Field>
            <Field label="Brand">
              {(a) => <input {...a} value={f.brand} onChange={(e) => set("brand", e.target.value)} maxLength={80} className={input} />}
            </Field>
            <Field label="Category">
              {(a) => (
                <select {...a} value={f.category} onChange={(e) => set("category", e.target.value)} className={input}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Short summary" hint="Shown on product cards and as the fallback search description." className="sm:col-span-2">
              {(a) => <input {...a} value={f.summary} onChange={(e) => set("summary", e.target.value)} maxLength={200} className={input} />}
            </Field>
            <Field label="Description" className="sm:col-span-2">
              {(a) => (
                <textarea
                  {...a}
                  rows={5}
                  value={f.description}
                  onChange={(e) => set("description", e.target.value)}
                  maxLength={4000}
                  className={`${input} py-3`}
                />
              )}
            </Field>
          </div>
        </Panel>

        <Panel title="Photos">
          <div className="grid gap-5 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
            <ImageField
              label="Main photo"
              value={photo}
              onChange={setPhoto}
              previewClass="aspect-[4/5]"
              hint="A tall photo (4:5) on a plain background works best."
            />
            <Field label="Alt text" hint="What the photo shows, for people using screen readers and for Google." error={errors.alt}>
              {(a) => <textarea {...a} rows={3} value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} className={`${input} py-3`} />}
            </Field>
          </div>
          <div className="mt-5 max-w-[260px]">
            <ImageField
              label="Hover photo (optional)"
              value={photo2}
              onChange={setPhoto2}
              previewClass="aspect-[4/5]"
              hint="Shown when a shopper points at the product in a list, e.g. the back or a worn view."
            />
          </div>
        </Panel>

        <Panel title={`Pricing & ${optLabel.toLowerCase()}s`} action={<span className="text-sm text-ink/60">Prices in £, VAT included</span>}>
          {errors.variants ? <p className="mb-3 text-sm font-semibold text-alert-ink">{errors.variants}</p> : null}
          <div className="mb-4 max-w-sm">
            <Field
              label="What do the choices differ by?"
              hint="For example Size, Colour, Volume, Weight or Flavour. Leave empty if the product has just one version."
            >
              {(a) => (
                <input {...a} value={f.optionName} onChange={(e) => set("optionName", e.target.value)} maxLength={40} placeholder="Size" className={input} />
              )}
            </Field>
          </div>
          <ul className="space-y-3">
            {variants.map((v, i) => (
              <li key={v.key} className="rounded-2xl bg-surface p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-bold">
                    {optLabel} {i + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => setVariants((l) => l.filter((x) => x.key !== v.key))}
                    className="rounded-full px-2 text-sm font-semibold text-alert-ink underline-offset-4 hover:underline"
                    aria-label={`Remove ${optLabel.toLowerCase()} ${v.label || i + 1}`}
                  >
                    Remove
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                  <Field label={optLabel} error={errors[`${v.key}.label`]}>
                    {(a) => <input {...a} value={v.label} onChange={(e) => setV(v.key, "label", e.target.value)} className={input} />}
                  </Field>
                  <Field label="SKU" error={errors[`${v.key}.sku`]}>
                    {(a) => (
                      <input
                        {...a}
                        value={v.sku}
                        onChange={(e) => setV(v.key, "sku", e.target.value)}
                        spellCheck={false}
                        className={`${input} font-mono text-[15px]`}
                      />
                    )}
                  </Field>
                  <Field label="Price" error={errors[`${v.key}.price`]}>
                    {(a) => <input {...a} inputMode="decimal" value={v.price} onChange={(e) => setV(v.key, "price", e.target.value)} className={input} />}
                  </Field>
                  <Field label="Was" error={errors[`${v.key}.compareAt`]}>
                    {(a) => (
                      <input {...a} inputMode="decimal" value={v.compareAt} onChange={(e) => setV(v.key, "compareAt", e.target.value)} className={input} />
                    )}
                  </Field>
                  <Field label="Stock" error={errors[`${v.key}.stock`]}>
                    {(a) => <input {...a} inputMode="numeric" value={v.stock} onChange={(e) => setV(v.key, "stock", e.target.value)} className={input} />}
                  </Field>
                  <Field label="Low at" error={errors[`${v.key}.low`]}>
                    {(a) => <input {...a} inputMode="numeric" value={v.low} onChange={(e) => setV(v.key, "low", e.target.value)} className={input} />}
                  </Field>
                </div>
                {Number(v.stock) <= Number(v.low) && /^\d+$/.test(v.stock) ? (
                  <p className="mt-2 text-sm font-semibold text-alert-ink">
                    {Number(v.stock) === 0 ? "Sold out: customers can't buy this." : `Low stock: ${v.stock} left.`}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() =>
              setVariants((l) => [
                ...l,
                {
                  key: `new-${Date.now()}`,
                  id: "",
                  label: "",
                  sku: "",
                  price: l[0]?.price ?? "",
                  compareAt: "",
                  stock: "0",
                  low: "5",
                  weightGrams: l[0]?.weightGrams ?? 0,
                },
              ])
            }
            className={`${btn.small} mt-3`}
          >
            + Add {optLabel.toLowerCase()}
          </button>
        </Panel>

        <Panel title="SEO">
          <div className="rounded-2xl border border-line p-4" aria-label="Google preview">
            <p className="text-xs text-ink/55">Preview in Google</p>
            <p className="mt-1 truncate text-sm text-[#202124]">
              {storeName.toLowerCase()}.example › product › {f.slug || "…"}
            </p>
            <p className="truncate text-lg leading-snug text-[#1a0dab]">{title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title}</p>
            <p className="line-clamp-2 text-sm text-[#4d5156]">
              {desc.length > DESC_MAX ? `${desc.slice(0, DESC_MAX - 1)}…` : desc || "Add a description so Google doesn't pick random text from the page."}
            </p>
          </div>
          <div className="mt-4 grid gap-4">
            <Field label="URL slug" error={errors.slug} hint={`/product/${f.slug}. Changing it breaks old links unless a redirect is added.`}>
              {(a) => (
                <div className="flex gap-2">
                  <input
                    {...a}
                    value={f.slug}
                    onChange={(e) => set("slug", e.target.value.toLowerCase())}
                    spellCheck={false}
                    className={`${input} font-mono text-[15px]`}
                  />
                  <button type="button" onClick={() => set("slug", slugify(f.name))} className={`${btn.small} shrink-0`}>
                    From name
                  </button>
                </div>
              )}
            </Field>
            <Field
              label={<Counter label="SEO title" n={title.length} max={TITLE_MAX} usingDefault={!f.seoTitle.trim()} />}
              error={errors.seoTitle}
              hint="Leave empty to use the product name and store name."
            >
              {(a) => (
                <input {...a} value={f.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} placeholder={`${f.name} | ${storeName}`} className={input} />
              )}
            </Field>
            <Field
              label={<Counter label="SEO description" n={desc.length} max={DESC_MAX} usingDefault={!f.seoDescription.trim()} />}
              error={errors.seoDescription}
              hint="Leave empty to use the short summary."
            >
              {(a) => (
                <textarea
                  {...a}
                  rows={3}
                  value={f.seoDescription}
                  onChange={(e) => set("seoDescription", e.target.value)}
                  placeholder={f.summary}
                  className={`${input} py-3`}
                />
              )}
            </Field>
            <KeywordsInput label="SEO keywords" value={f.seoKeywords} onChange={(v) => set("seoKeywords", v)} />
          </div>
        </Panel>
      </div>

      <div className="min-w-0">
        <div className="space-y-6 lg:sticky lg:top-6">
          <Panel title="Status">
            <Field
              label="Visible on the shop?"
              hint={
                f.status === "draft"
                  ? "Draft: hidden until you set it to Active."
                  : f.status === "archived"
                    ? "Archived: hidden; past orders and reports keep it."
                    : "Active: shoppers can find and buy it."
              }
            >
              {(a) => (
                <select {...a} value={f.status} onChange={(e) => set("status", e.target.value as typeof f.status)} className={input}>
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              )}
            </Field>
            <div className="mt-4">
              <Toggle
                checked={f.featured}
                onChange={(v) => set("featured", v)}
                label="Featured"
                hint="Shown in the home page “Featured products” section, if that section is switched on."
              />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[15px]">
              <div>
                <dt className="text-sm text-ink/60">Price</dt>
                <dd className="font-semibold tabular-nums">
                  {prices.length
                    ? Math.min(...prices) === Math.max(...prices)
                      ? money(prices[0])
                      : `${money(Math.min(...prices))}–${money(Math.max(...prices))}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-ink/60">In stock</dt>
                <dd className="font-semibold tabular-nums">{stock}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink/60">{optLabel}s</dt>
                <dd className="font-semibold tabular-nums">{variants.length}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink/60">Sold out</dt>
                <dd className={`font-semibold tabular-nums ${soldOut ? "text-alert-ink" : ""}`}>{soldOut}</dd>
              </div>
            </dl>
            {!isNew && initial.status === "active" ? (
              <Link href={`/product/${initial.slug}`} target="_blank" rel="noopener" className={`${btn.secondary} mt-4 w-full`}>
                <Icon name="external" className="h-5 w-5" />
                View on store
              </Link>
            ) : null}
            {errCount ? <Notice tone="error">{errCount === 1 ? "1 field needs" : `${errCount} fields need`} fixing before this can be saved.</Notice> : null}
            <div className="mt-3">
              <SubmitFeedback s={save} />
            </div>
            <button type="submit" disabled={save.pending} className={`${btn.primary} mt-3 w-full`}>
              {save.pending ? "Saving…" : isNew ? "Create product" : "Save product"}
            </button>
            {dirty ? <p className="mt-2 text-center text-sm text-ink/60">Unsaved changes</p> : null}
          </Panel>

          {!isNew ? (
            <Panel title={initial.status === "archived" ? "Restore" : "Archive"}>
              <p className="text-[15px] text-ink/75">
                {initial.status === "archived"
                  ? "Bring the product back as Active."
                  : "Archiving hides the product from the shop and search. Past orders and reports keep it, and you can restore it later."}
              </p>
              <SubmitFeedback s={archive} />
              <div className="mt-3">
                {archive.needsCode ? (
                  <button
                    type="button"
                    disabled={archive.pending}
                    onClick={() => archive.run({ id: initial.id, archive: initial.status !== "archived" })}
                    className={btn.danger}
                  >
                    Confirm with code
                  </button>
                ) : initial.status === "archived" ? (
                  <button type="button" disabled={archive.pending} onClick={() => archive.run({ id: initial.id, archive: false })} className={btn.secondary}>
                    Restore product
                  </button>
                ) : (
                  <ConfirmButton
                    label="Archive product"
                    title={`Archive “${initial.name}”?`}
                    body={<p>It disappears from the shop, search and the home page straight away. Orders and reports keep it, and you can restore it later.</p>}
                    confirmLabel="Archive product"
                    disabled={archive.pending}
                    onConfirm={() => archive.run({ id: initial.id, archive: true })}
                  />
                )}
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
    </form>
  );
}

function Counter({ label, n, max, usingDefault }: { label: string; n: number; max: number; usingDefault: boolean }) {
  const over = n > max;
  return (
    <span className="flex w-full items-baseline justify-between gap-2">
      <span>{label}</span>
      <span className={`text-xs font-semibold tabular-nums ${over ? "text-alert-ink" : n > max * 0.85 ? "text-ink" : "text-ink/55"}`} aria-live="polite">
        {n}/{max}
        {usingDefault ? " (default)" : ""}
        {over ? " · will be cut off" : ""}
      </span>
    </span>
  );
}
