"use client";

import { useRouter } from "next/navigation";
import { t } from "@/config/strings";
import { toQuery, type FilterState, type SortKey } from "@/lib/filters";

/** Minimal sort control: an uppercase text select with a thin chevron. */
export function SortSelect({ state }: { state: FilterState }) {
  const router = useRouter();
  return (
    <label className="relative inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em]">
      <span className="hidden text-ink/55 md:inline">{t.shop.sort}:</span>
      <span className="sr-only md:hidden">{t.shop.sort}</span>
      <select
        value={state.sort}
        onChange={(e) => router.push(`/shop${toQuery({ ...state, sort: e.target.value as SortKey })}`, { scroll: false })}
        className="h-9 max-w-[150px] cursor-pointer appearance-none truncate bg-transparent pr-5 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink hover:text-ink/60 sm:max-w-none"
      >
        {Object.entries(t.shop.sortOptions).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
      <svg viewBox="0 0 12 12" className="pointer-events-none absolute right-0 h-2.5 w-2.5" aria-hidden>
        <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      </svg>
    </label>
  );
}
