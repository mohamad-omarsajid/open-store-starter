"use client";

import Link from "next/link";
import { useState } from "react";
import type { ProductCardData } from "@/data/types";
import { ProductCard } from "./product-card";

/**
 * A product row with text tabs (e.g. Men / Women / Juniors). Switching tabs
 * fades the new row in; nothing else moves.
 */
export function ProductTabs({
  id,
  title,
  tabs,
}: {
  id: string;
  title: string;
  tabs: { id: string; label: string; href: string; products: ProductCardData[] }[];
}) {
  const [on, setOn] = useState(tabs[0]?.id);
  const current = tabs.find((x) => x.id === on) ?? tabs[0];
  if (!current) return null;

  return (
    <section aria-labelledby={id} className="mx-auto max-w-[var(--sec-w,1440px)] px-4 pt-[var(--sec-gap-m,80px)] sm:px-6 sm:pt-[var(--sec-gap,80px)]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h2 id={id} className="font-display text-[clamp(1.6rem,3vw,2.25rem)] font-semibold tracking-[-0.02em]">
          {title}
        </h2>
        <div role="tablist" aria-label={title} className="flex gap-6">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={tb.id === current.id}
              aria-controls={`${id}-panel`}
              onClick={() => setOn(tb.id)}
              className={`pb-1 text-[13px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                tb.id === current.id ? "border-b border-ink" : "text-ink/45 hover:text-ink"
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-label={current.label}>
        <ul key={current.id} className="animate-fade-up mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 lg:grid-cols-4">
          {current.products.map((p) => (
            <li key={p.id}>
              <ProductCard p={p} />
            </li>
          ))}
        </ul>
        <div className="mt-10 text-center">
          <Link
            href={current.href}
            className="inline-flex h-12 items-center border border-ink px-8 text-[13px] font-semibold uppercase tracking-[0.12em] transition-colors hover:bg-ink hover:text-white"
          >
            View all {current.label.toLowerCase()}
          </Link>
        </div>
      </div>
    </section>
  );
}
