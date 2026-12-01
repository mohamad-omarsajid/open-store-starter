"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { currencies, type CategoryId, type StageId } from "@/config/store";
import { useTaxonomy } from "./site-context";
import { useStore } from "./store-provider";
import { t } from "@/config/strings";
import { toQuery, type FilterState } from "@/lib/filters";

const showCount = (n: number) => (n === 1 ? "Show 1 item" : `Show ${n} items`);

/**
 * Filter drawer (BRD decision 2c), sliding in from the right. Edits a draft
 * and shows a live result count from the server before applying.
 */
export function FilterSheet({ state, brands, activeCount }: { state: FilterState; brands: string[]; activeCount: number }) {
  const { categories, ranges: stages } = useTaxonomy();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<FilterState>(state);
  const [count, setCount] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { currency } = useStore();
  const rate = currencies[currency].rate;

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/count${toQuery(draft)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => setCount(d.count))
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [draft, open]);

  const show = () => {
    setDraft(state);
    setCount(null);
    setOpen(true);
    dialog.current?.showModal();
  };
  const hide = () => {
    setOpen(false);
    dialog.current?.close();
  };
  const apply = () => {
    hide();
    router.push(`/shop${toQuery(draft)}`, { scroll: false });
  };

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const chip = (on: boolean) =>
    `inline-flex h-9 items-center border px-3.5 text-[12px] font-semibold uppercase tracking-[0.08em] transition-colors ${
      on ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink"
    }`;
  const legend = "mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/60";

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="inline-flex h-9 shrink-0 items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] hover:text-ink/60"
        aria-haspopup="dialog"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path d="M4 7h10M18 7h2M4 17h4M12 17h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        Filter
        {activeCount ? <span className="tabular-nums">({activeCount})</span> : null}
      </button>

      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) hide();
        }}
        aria-labelledby="filter-title"
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-[420px] overflow-hidden bg-transparent p-0 backdrop:bg-ink/35"
      >
        {open ? (
          <div className="animate-drawer-right flex h-full flex-col bg-surface text-ink">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
              <h2 id="filter-title" className="text-[13px] font-semibold uppercase tracking-[0.14em]">
                {t.shop.sheet.title}
              </h2>
              <button type="button" onClick={hide} className="-mr-2 grid h-10 w-10 place-items-center hover:text-ink/60" aria-label={t.shop.sheet.close}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="flex-1 divide-y divide-line overflow-y-auto px-5">
              <fieldset className="py-5">
                <legend className={`${legend} float-left w-full`}>{t.shop.sheet.category}</legend>
                <div className="clear-both flex flex-wrap gap-2">
                  {categories.map((c) => (
                    <button key={c.id} type="button" aria-pressed={draft.cat === c.id} className={chip(draft.cat === c.id)} onClick={() => setDraft({ ...draft, cat: draft.cat === c.id ? undefined : (c.id as CategoryId) })}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="py-5">
                <legend className={`${legend} float-left w-full`}>Range</legend>
                <div className="clear-both flex flex-wrap gap-2">
                  {stages.map((s) => (
                    <button key={s.id} type="button" aria-pressed={draft.stages.includes(s.id as StageId)} className={chip(draft.stages.includes(s.id as StageId))} onClick={() => setDraft({ ...draft, stages: toggle(draft.stages, s.id as StageId) })}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              {brands.length ? (
                <fieldset className="py-5">
                  <legend className={`${legend} float-left w-full`}>Line</legend>
                  <div className="clear-both flex flex-wrap gap-2">
                    {brands.map((b) => (
                      <button key={b} type="button" aria-pressed={draft.brands.includes(b)} className={chip(draft.brands.includes(b))} onClick={() => setDraft({ ...draft, brands: toggle(draft.brands, b) })}>
                        {b}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ) : null}

              <fieldset className="py-5">
                <legend className={`${legend} float-left w-full`}>
                  {t.shop.sheet.price} ({currencies[currency].label})
                </legend>
                <div className="clear-both flex items-center gap-3">
                  {(["min", "max"] as const).map((k) => (
                    <label key={k} className="flex flex-1 flex-col gap-1.5 text-[11px] uppercase tracking-[0.1em] text-ink/60">
                      {t.shop.sheet[k]}
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={draft[k] ? Math.round(draft[k]! * rate) : ""}
                        onChange={(e) => setDraft({ ...draft, [k]: e.target.value ? Math.round((Number(e.target.value) / rate) * 100) / 100 : undefined })}
                        className="h-11 w-full border border-line px-3 text-base normal-case tracking-normal text-ink focus:border-ink"
                      />
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="py-5">
                <legend className={`${legend} float-left w-full`}>{t.shop.sheet.rating}</legend>
                <div className="clear-both flex flex-wrap gap-2">
                  {[4.5, 4, 3].map((r) => (
                    <button key={r} type="button" aria-pressed={draft.rating === r} className={chip(draft.rating === r)} onClick={() => setDraft({ ...draft, rating: draft.rating === r ? undefined : r })}>
                      {r}★ and up
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="py-5">
                <legend className={`${legend} float-left w-full`}>{t.shop.sheet.availability}</legend>
                <div className="clear-both flex flex-wrap gap-2">
                  <button type="button" aria-pressed={draft.stock} className={chip(draft.stock)} onClick={() => setDraft({ ...draft, stock: !draft.stock })}>
                    {t.shop.quick.stock}
                  </button>
                  <button type="button" aria-pressed={draft.sale} className={chip(draft.sale)} onClick={() => setDraft({ ...draft, sale: !draft.sale })}>
                    {t.shop.quick.sale}
                  </button>
                </div>
              </fieldset>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-line p-5">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, cat: undefined, brands: [], stages: [], min: undefined, max: undefined, rating: undefined, stock: false, sale: false })}
                className="h-12 border border-ink text-[12px] font-semibold uppercase tracking-[0.12em] hover:bg-ink hover:text-white"
              >
                {t.shop.clearAll}
              </button>
              <button
                type="button"
                onClick={apply}
                disabled={count === 0}
                aria-live="polite"
                className="h-12 bg-ink px-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:bg-ink/85 disabled:bg-line disabled:text-ink/55"
              >
                {count === null ? "Apply" : count === 0 ? "No matches" : showCount(count)}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
