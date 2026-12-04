"use client";

import { useEffect, useState } from "react";
import type { ProductCardData } from "@/data/types";
import { ProductCard } from "./product-card";

const KEY = "store:viewed";
const MAX = 12;

function readIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Put on product pages: remembers this product on this device (newest first). */
export function RecordView({ id }: { id: string }) {
  useEffect(() => {
    try {
      const ids = [id, ...readIds().filter((x) => x !== id)].slice(0, MAX);
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {}
  }, [id]);
  return null;
}

/**
 * "Recently viewed" home section: the shopper's own recently viewed products,
 * kept on this device only. Renders nothing until they've viewed something.
 */
export function RecentlyViewed({ title, limit, excludeId }: { title: string; limit: number; excludeId?: string }) {
  const [items, setItems] = useState<ProductCardData[] | null>(null);

  useEffect(() => {
    const ids = readIds().filter((x) => x !== excludeId).slice(0, limit);
    if (!ids.length) return;
    const ctrl = new AbortController();
    fetch(`/api/products?ids=${ids.map(encodeURIComponent).join(",")}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { products?: ProductCardData[] } | null) => {
        const byId = new Map((d?.products ?? []).map((p) => [p.id, p]));
        setItems(ids.map((i) => byId.get(i)).filter((p): p is ProductCardData => Boolean(p)));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [limit, excludeId]);

  if (!items?.length) return null;
  return (
    <section aria-labelledby="recent-title" className="mx-auto max-w-[var(--sec-w,1440px)] px-4 pt-[var(--sec-gap-m,80px)] sm:px-6 sm:pt-[var(--sec-gap,80px)]">
      <h2 id="recent-title" className="font-display text-[clamp(1.6rem,3vw,2.25rem)] font-semibold tracking-[-0.02em]">
        {title || "Recently viewed"}
      </h2>
      <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 lg:grid-cols-4">
        {items.map((p) => (
          <li key={p.id}>
            <ProductCard p={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}
