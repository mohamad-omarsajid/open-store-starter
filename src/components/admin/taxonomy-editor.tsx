"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmButton } from "./confirm";
import { Field, SubmitFeedback, useAdminSubmit, useUnsavedGuard } from "./form-kit";
import { ImageField } from "./image-field";
import { KeywordsInput } from "./keywords-input";
import { submitAttributeLabel, submitTaxonomy, submitTaxonomyDelete, submitTaxonomyOrder, type TaxonomyKind } from "./submit";
import { Icon, btn, input } from "./ui";
import { sized } from "@/lib/image-loader";

export type TaxItem = { id: string; label: string; blurb: string; photo: string | null; sort: number; products: number | null; seoKeywords?: string };
type Kind = TaxonomyKind;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

const shopHref = (kind: Kind, id: string) => (kind === "category" ? `/shop?cat=${id}` : kind === "audience" ? `/shop?collection=${id}` : `/shop?stage=${id}`);
const plural = (noun: string) => (noun.endsWith("y") ? `${noun.slice(0, -1)}ies` : `${noun}s`);

export function TaxonomyEditor({
  kind,
  items: rawItems,
  startNew,
  noun,
}: {
  kind: Kind;
  items: TaxItem[] | null | undefined;
  startNew: boolean;
  noun: string;
}) {
  // A missing list (an unexpected backend answer) shows as an empty list rather than crashing the page.
  const items = Array.isArray(rawItems) ? rawItems : [];
  const [order, setOrder] = useState(items.map((i) => i.id));
  const [editing, setEditing] = useState<string | "new" | null>(startNew ? "new" : null);
  const saveOrder = useAdminSubmit(submitTaxonomyOrder);
  const byId = new Map(items.map((i) => [i.id, i]));
  // Items saved elsewhere (after a refresh) keep their place; new ones go last.
  const list = [...order.filter((id) => byId.has(id)), ...items.filter((i) => !order.includes(i.id)).map((i) => i.id)].map((id) => byId.get(id)!);
  const orderChanged = list.some((x, n) => x.id !== items[n]?.id);
  useUnsavedGuard(orderChanged);

  const moveTo = (from: number, to: number) => {
    const ids = list.map((x) => x.id);
    const [x] = ids.splice(from, 1);
    ids.splice(to, 0, x);
    setOrder(ids);
  };

  return (
    <div className="space-y-4">
      {editing === "new" ? (
        <div className="animate-fade rounded-[24px] border-2 border-ink bg-white p-5 sm:p-6">
          <h2 className="mb-4 font-display text-xl font-bold tracking-[-0.02em]">New {noun}</h2>
          <ItemForm kind={kind} noun={noun} nextSort={items.length} existing={items.map((i) => i.id)} onClose={() => setEditing(null)} />
        </div>
      ) : null}

      {list.length ? (
        <ol className="overflow-hidden rounded-[24px] bg-white">
          {list.map((it, i) => (
            <li key={it.id} className="border-b border-line last:border-0">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface">
                  {/* eslint-disable-next-line @next/next/no-img-element -- taxonomy photo thumbnail */}
                  {it.photo ? <img src={sized(it.photo, 384)} alt="" className="h-full w-full object-cover" /> : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{it.label}</p>
                  <p className="text-sm text-ink/60">
                    <span className="font-mono">{it.id}</span>
                    {it.products !== null ? ` · ${it.products} ${it.products === 1 ? "product" : "products"}` : ""}
                    {!it.photo ? " · no photo yet" : ""}
                  </p>
                </div>
                <span className="inline-flex gap-1">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moveTo(i, i - 1)}
                    aria-label={`Move ${it.label} up`}
                    className={`${btn.small} !px-2.5`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={i === list.length - 1}
                    onClick={() => moveTo(i, i + 1)}
                    aria-label={`Move ${it.label} down`}
                    className={`${btn.small} !px-2.5`}
                  >
                    ↓
                  </button>
                </span>
                <Link href={shopHref(kind, it.id)} target="_blank" rel="noopener" className={btn.small} aria-label={`View ${it.label} on the store`}>
                  <Icon name="external" className="h-4 w-4" />
                  View
                </Link>
                <button type="button" aria-expanded={editing === it.id} onClick={() => setEditing(editing === it.id ? null : it.id)} className={btn.small}>
                  {editing === it.id ? "Close" : "Edit"}
                </button>
              </div>
              {editing === it.id ? (
                <div className="animate-fade border-t border-line bg-surface/50 px-4 py-4 sm:px-5">
                  <ItemForm kind={kind} noun={noun} item={it} nextSort={it.sort} existing={[]} onClose={() => setEditing(null)} />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <div className="rounded-[24px] bg-white px-6 py-10 text-center">
          <p className="font-display text-xl font-bold">No {plural(noun)} yet</p>
          <p className="mx-auto mt-1 max-w-md text-ink/70">Create one so shoppers can browse by it, then pick it on each product.</p>
          <button type="button" onClick={() => setEditing("new")} className={`${btn.primary} mt-4`}>
            New {noun}
          </button>
        </div>
      )}

      {orderChanged ? (
        <div className="sticky bottom-3 z-20 rounded-[20px] border-2 border-ink bg-white p-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 font-semibold">The order changed. The shop shows them in this order.</p>
            <button type="button" onClick={() => setOrder(items.map((x) => x.id))} className={btn.secondary}>
              Discard
            </button>
            <button type="button" disabled={saveOrder.pending} onClick={() => saveOrder.run({ kind, ids: list.map((x) => x.id) })} className={btn.primary}>
              Save order
            </button>
          </div>
          <SubmitFeedback s={saveOrder} />
        </div>
      ) : null}
    </div>
  );
}

function ItemForm({
  kind,
  noun,
  item,
  nextSort,
  existing,
  onClose,
}: {
  kind: Kind;
  noun: string;
  item?: TaxItem;
  nextSort: number;
  existing: string[];
  onClose: () => void;
}) {
  const s = useAdminSubmit(submitTaxonomy);
  const del = useAdminSubmit(submitTaxonomyDelete);
  const [label, setLabel] = useState(item?.label ?? "");
  const [slug, setSlug] = useState(item?.id ?? "");
  const [slugTouched, setSlugTouched] = useState(false);
  const [blurb, setBlurb] = useState(item?.blurb ?? "");
  const [photo, setPhoto] = useState<string | null>(item?.photo ?? null);
  const [keywords, setKeywords] = useState(item?.seoKeywords ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty =
    label !== (item?.label ?? "") ||
    blurb !== (item?.blurb ?? "") ||
    photo !== (item?.photo ?? null) ||
    keywords !== (item?.seoKeywords ?? "") ||
    (!item && slug !== "");
  useUnsavedGuard(dirty);
  const effectiveSlug = item ? item.id : slugTouched ? slug : slugify(label);
  const inUse = (item?.products ?? 0) > 0;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (item && del.needsCode) return void del.run({ kind, id: item.id, label: item.label });
        const err: Record<string, string> = {};
        if (!label.trim()) err.label = "Give it a name shoppers will see.";
        if (!item) {
          if (!SLUG.test(effectiveSlug)) err.slug = "Lowercase letters, numbers and single hyphens, e.g. new-arrivals.";
          else if (existing.includes(effectiveSlug)) err.slug = "That web address is already used.";
        }
        setErrors(err);
        if (Object.keys(err).length) return s.reset();
        s.run({
          kind,
          id: effectiveSlug,
          label: label.trim(),
          blurb: blurb.trim(),
          photo,
          sort: nextSort,
          ...(kind === "category" ? { seoKeywords: keywords } : {}),
        });
      }}
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
        <div className="space-y-4">
          <Field label="Name" error={errors.label}>
            {(a) => <input {...a} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} className={input} />}
          </Field>
          {item ? (
            <div>
              <p className="mb-1 text-sm font-semibold">Web address</p>
              <p className="rounded-2xl bg-surface px-3.5 py-2.5 font-mono text-[15px]">{shopHref(kind, item.id)}</p>
              <p className="mt-1 text-sm text-ink/60">Fixed after creation, so links and bookmarks keep working.</p>
            </div>
          ) : (
            <Field label="Web address" hint={`Used in links: ${shopHref(kind, effectiveSlug || "…")}. It can't be changed later.`} error={errors.slug}>
              {(a) => (
                <input
                  {...a}
                  value={effectiveSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase());
                  }}
                  spellCheck={false}
                  className={`${input} font-mono`}
                />
              )}
            </Field>
          )}
          {kind === "category" ? (
            <>
              <Field label="Short description" hint="Shown under the name on category tiles.">
                {(a) => <input {...a} value={blurb} onChange={(e) => setBlurb(e.target.value)} maxLength={200} className={input} />}
              </Field>
              <KeywordsInput label="SEO keywords" value={keywords} onChange={setKeywords} hint="Words people might search for to find this category." />
            </>
          ) : null}
        </div>
        {kind === "stage" ? (
          <p className="text-[15px] text-ink/65">Ranges have no photo: they are shown as a filter in the shop.</p>
        ) : (
          <ImageField
            label="Photo"
            value={photo}
            onChange={setPhoto}
            previewClass="aspect-[4/5] max-w-[240px]"
            hint="Used on the home page tiles. A tall photo works best."
          />
        )}
      </div>
      <SubmitFeedback s={s} />
      {item ? <SubmitFeedback s={del} /> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={s.pending} className={btn.primary}>
          {s.pending ? "Saving…" : item ? `Save ${noun}` : `Create ${noun}`}
        </button>
        <button type="button" onClick={onClose} className={btn.secondary}>
          Cancel
        </button>
        {item ? (
          inUse ? (
            <p className="w-full text-sm text-ink/65 sm:ml-auto sm:w-auto sm:self-center">
              Can&apos;t delete: {item.products} {item.products === 1 ? "product uses" : "products use"} it. Move them to another {noun} first.
            </p>
          ) : (
            <ConfirmButton
              label={del.needsCode ? "Confirm delete" : `Delete ${noun}`}
              title={`Delete “${item.label}”?`}
              body={
                <p>
                  It disappears from the shop and its link ({shopHref(kind, item.id)}) stops working.
                  {kind !== "category" ? ` Products in it lose this ${noun}; they stay in the shop.` : ""} This can&apos;t be undone.
                </p>
              }
              confirmLabel={`Delete ${noun}`}
              onConfirm={() => del.run({ kind, id: item.id, label: item.label })}
              className={`${btn.danger} sm:ml-auto`}
            />
          )
        ) : null}
      </div>
    </form>
  );
}

/** Rename the attribute itself, e.g. "Department" → "Collection". Shown in shop filters and menus. */
export function AttributeLabelForm({ attrKey, label }: { attrKey: "audience" | "stage"; label: string }) {
  const s = useAdminSubmit(submitAttributeLabel);
  const [v, setV] = useState(label);
  const [err, setErr] = useState<string | null>(null);
  useUnsavedGuard(v !== label && s.state.kind !== "done");
  return (
    <form
      noValidate
      className="mb-6 rounded-[24px] bg-white p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.trim()) return setErr("Give it a name, e.g. Department.");
        setErr(null);
        s.run({ key: attrKey, label: v.trim() });
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <Field label="What shoppers see this called" hint="Shown above these choices in shop filters." error={err}>
            {(a) => <input {...a} value={v} onChange={(e) => setV(e.target.value)} maxLength={60} className={input} />}
          </Field>
        </div>
        <button type="submit" disabled={s.pending || v === label} className={`${btn.secondary} mb-[1.6rem]`}>
          Rename
        </button>
      </div>
      <SubmitFeedback s={s} />
    </form>
  );
}
