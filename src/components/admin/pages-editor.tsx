"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmButton } from "./confirm";
import { Field, SubmitFeedback, Toggle, useAdminSubmit, useUnsavedGuard } from "./form-kit";
import { KeywordsInput } from "./keywords-input";
import { submitPage, submitPageDelete, submitPageOrder } from "./submit";
import { Icon, Panel, btn, input } from "./ui";
import { fmt } from "./format";

export type PageItem = {
  id: string;
  slug: string;
  title: string;
  body: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  published: boolean;
  showInFooter: boolean;
  sort: number;
  updatedAt: string;
};

/** Addresses the shop already uses; a page can't take them. */
export const RESERVED = [
  "shop",
  "product",
  "cart",
  "checkout",
  "account",
  "admin",
  "api",
  "signin",
  "track",
  "order",
  "privacy",
  "wishlist",
  "reset-password",
  "maintenance",
  "pages",
];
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

// ------------------------------------------------------------------- list

export function PagesList({ pages }: { pages: PageItem[] }) {
  const [order, setOrder] = useState(pages.map((p) => p.id));
  const saveOrder = useAdminSubmit(submitPageOrder);
  const byId = new Map(pages.map((p) => [p.id, p]));
  const list = [...order.filter((id) => byId.has(id)), ...pages.filter((p) => !order.includes(p.id)).map((p) => p.id)].map((id) => byId.get(id)!);
  const changed = list.some((p, i) => p.id !== pages[i]?.id);
  useUnsavedGuard(changed);
  const move = (from: number, to: number) => {
    const ids = list.map((p) => p.id);
    const [x] = ids.splice(from, 1);
    ids.splice(to, 0, x);
    setOrder(ids);
  };

  if (!pages.length)
    return (
      <div className="rounded-[24px] bg-white px-6 py-10 text-center">
        <p className="font-display text-xl font-bold">No pages yet</p>
        <p className="mx-auto mt-1 max-w-md text-ink/70">
          Pages are for things like About us, Delivery and returns, or Contact. Create one, then show it in the footer.
        </p>
        <Link href="/admin/pages/new" className={`${btn.primary} mt-4`}>
          New page
        </Link>
      </div>
    );

  return (
    <div className="space-y-4">
      <ol className="overflow-hidden rounded-[24px] bg-white">
        {list.map((p, i) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-5">
            <div className="min-w-0 flex-1 basis-56">
              <Link href={`/admin/pages/${p.id}`} className="rounded font-semibold underline-offset-4 hover:underline">
                {p.title || "(untitled)"}
              </Link>
              <p className="text-sm text-ink/60">
                <span className="font-mono">/pages/{p.slug}</span>
                {p.updatedAt ? ` · updated ${fmt.date(p.updatedAt)}` : ""}
              </p>
            </div>
            <span className="flex flex-wrap gap-1.5">
              <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${p.published ? "bg-ok-soft text-ok" : "bg-line/70 text-ink/70"}`}>
                {p.published ? "Published" : "Draft"}
              </span>
              {p.showInFooter ? <span className="rounded-full bg-accent px-2.5 py-0.5 text-[13px] font-semibold">In footer</span> : null}
            </span>
            <span className="inline-flex gap-1">
              <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${p.title} up`} className={`${btn.small} !px-2.5`}>
                ↑
              </button>
              <button
                type="button"
                disabled={i === list.length - 1}
                onClick={() => move(i, i + 1)}
                aria-label={`Move ${p.title} down`}
                className={`${btn.small} !px-2.5`}
              >
                ↓
              </button>
            </span>
            {p.published ? (
              <Link href={`/pages/${p.slug}`} target="_blank" rel="noopener" className={btn.small} aria-label={`View ${p.title} on the store`}>
                <Icon name="external" className="h-4 w-4" />
                View
              </Link>
            ) : null}
            <Link href={`/admin/pages/${p.id}`} className={btn.small}>
              Edit
            </Link>
          </li>
        ))}
      </ol>
      {changed ? (
        <div className="sticky bottom-3 z-20 rounded-[20px] border-2 border-ink bg-white p-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 font-semibold">The order changed. Footer links follow this order.</p>
            <button type="button" onClick={() => setOrder(pages.map((p) => p.id))} className={btn.secondary}>
              Discard
            </button>
            <button type="button" disabled={saveOrder.pending} onClick={() => saveOrder.run({ ids: list.map((p) => p.id) })} className={btn.primary}>
              Save order
            </button>
          </div>
          <SubmitFeedback s={saveOrder} />
        </div>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------- form

export function PageForm({ initial, takenSlugs }: { initial: PageItem | null; takenSlugs: string[] }) {
  const router = useRouter();
  const isNew = !initial;
  const start = {
    title: initial?.title ?? "",
    slug: initial?.slug ?? "",
    body: initial?.body ?? "",
    seoTitle: initial?.seoTitle ?? "",
    seoDescription: initial?.seoDescription ?? "",
    seoKeywords: initial?.seoKeywords ?? "",
    published: initial?.published ?? false,
    showInFooter: initial?.showInFooter ?? false,
  };
  const [f, setF] = useState(start);
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const s = useAdminSubmit(submitPage);
  const del = useAdminSubmit(async (input: { id: string; title: string }, code: string | undefined, mode: "preview" | "live") => {
    const r = await submitPageDelete(input, code, mode);
    if (r.ok) router.push("/admin/pages");
    return r;
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const slug = isNew && !slugTouched ? slugify(f.title) : f.slug;
  useUnsavedGuard(JSON.stringify({ ...f, slug }) !== JSON.stringify({ ...start, slug: start.slug || slugify(start.title) }) && s.state.kind !== "done");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (initial && del.needsCode) return void del.run({ id: initial.id, title: initial.title });
    const err: Record<string, string> = {};
    if (!f.title.trim()) err.title = "Give the page a title.";
    if (isNew) {
      if (!SLUG.test(slug)) err.slug = "Use lowercase letters, numbers and single hyphens, e.g. about-us.";
      else if (RESERVED.includes(slug)) err.slug = `“${slug}” is already used by the shop. Pick another address.`;
      else if (takenSlugs.includes(slug)) err.slug = "Another page already uses this address.";
    }
    if (f.seoTitle.length > 70) err.seoTitle = "Keep it under 70 characters.";
    if (f.seoDescription.length > 200) err.seoDescription = "Keep it under 200 characters.";
    setErrors(err);
    if (Object.keys(err).length) return s.reset();
    s.run({ id: initial?.id, ...f, slug, title: f.title.trim(), seoTitle: f.seoTitle.trim(), seoDescription: f.seoDescription.trim() });
  }

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <Panel title="Content">
          <div className="grid gap-4">
            <Field label="Title" error={errors.title}>
              {(a) => <input {...a} value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} className={input} />}
            </Field>
            {isNew ? (
              <Field label="Address" hint={`The page will be at /pages/${slug || "…"}. It can't be changed after the page is created.`} error={errors.slug}>
                {(a) => (
                  <input
                    {...a}
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      set("slug", e.target.value.toLowerCase());
                    }}
                    spellCheck={false}
                    className={`${input} font-mono`}
                  />
                )}
              </Field>
            ) : (
              <div>
                <p className="mb-1 text-sm font-semibold">Address</p>
                <p className="rounded-2xl bg-surface px-3.5 py-2.5 font-mono text-[15px]">/pages/{initial.slug}</p>
                <p className="mt-1 text-sm text-ink/60">Fixed, so links to this page keep working.</p>
              </div>
            )}
            <Field label="Text" hint="Blank line = new paragraph.">
              {(a) => (
                <textarea
                  {...a}
                  rows={16}
                  value={f.body}
                  onChange={(e) => set("body", e.target.value)}
                  maxLength={20000}
                  className={`${input} py-3 leading-relaxed`}
                />
              )}
            </Field>
          </div>
        </Panel>
        <Panel title="SEO">
          <div className="grid gap-4">
            <Field label="SEO title" hint="Leave empty to use the page title." error={errors.seoTitle}>
              {(a) => (
                <input {...a} value={f.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} placeholder={f.title} maxLength={90} className={input} />
              )}
            </Field>
            <Field label="SEO description" hint={`${f.seoDescription.length}/160 characters. Shown under the title in Google.`} error={errors.seoDescription}>
              {(a) => (
                <textarea
                  {...a}
                  rows={3}
                  value={f.seoDescription}
                  onChange={(e) => set("seoDescription", e.target.value)}
                  maxLength={300}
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
          <Panel title="Visibility">
            <div className="space-y-4">
              <Toggle
                checked={f.published}
                onChange={(v) => set("published", v)}
                label="Published"
                hint="Off: only you can see it here; visitors get “page not found”."
              />
              <Toggle
                checked={f.showInFooter}
                onChange={(v) => set("showInFooter", v)}
                label="Show in the footer"
                hint="Adds a link at the bottom of every page (only while published)."
              />
            </div>
            {!isNew && initial.published ? (
              <Link href={`/pages/${initial.slug}`} target="_blank" rel="noopener" className={`${btn.secondary} mt-4 w-full`}>
                <Icon name="external" className="h-5 w-5" />
                View page
              </Link>
            ) : null}
            <SubmitFeedback s={s} />
            <button type="submit" disabled={s.pending} className={`${btn.primary} mt-4 w-full`}>
              {s.pending ? "Saving…" : isNew ? "Create page" : "Save page"}
            </button>
          </Panel>
          {initial ? (
            <Panel title="Delete">
              <p className="text-[15px] text-ink/75">Removes the page and its footer link. Links to it will show “page not found”.</p>
              <SubmitFeedback s={del} />
              <div className="mt-3">
                {del.needsCode ? (
                  <button type="button" disabled={del.pending} onClick={() => del.run({ id: initial.id, title: initial.title })} className={btn.danger}>
                    Confirm with code
                  </button>
                ) : (
                  <ConfirmButton
                    label="Delete page"
                    title={`Delete “${initial.title}”?`}
                    body={<p>The page and its footer link are removed, and /pages/{initial.slug} will show “page not found”. This can&apos;t be undone.</p>}
                    confirmLabel="Delete page"
                    disabled={del.pending}
                    onConfirm={() => del.run({ id: initial.id, title: initial.title })}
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
