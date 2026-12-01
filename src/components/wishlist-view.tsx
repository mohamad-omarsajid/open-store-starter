"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/config/strings";
import type { ProductCardData } from "@/data/types";
import { ProductCard } from "./product-card";
import { useStore } from "./store-provider";

const grid = "grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4";

export function WishlistView() {
  const { wishlist, ready } = useStore();
  const [items, setItems] = useState<ProductCardData[] | null>(null);
  const key = wishlist.join(",");

  useEffect(() => {
    if (!ready || !key) return;
    const ctrl = new AbortController();
    fetch(`/api/products?ids=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => setItems(d.products))
      .catch(() => {});
    return () => ctrl.abort();
  }, [key, ready]);

  if (ready && wishlist.length === 0) {
    return (
      <div className="mt-8 border border-line px-6 py-14 text-center sm:py-20">
        <svg viewBox="0 0 24 24" className="mx-auto h-9 w-9" aria-hidden>
          <path
            d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.6 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
        <h2 className="mt-5 text-[15px] font-semibold uppercase tracking-[0.12em]">{t.wishlist.empty}</h2>
        <p className="mx-auto mt-3 max-w-sm text-[14px] text-ink/65">{t.wishlist.emptyBody}</p>
        <Link
          href="/shop"
          className="mt-8 inline-flex h-12 items-center justify-center bg-ink px-8 text-[12px] font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-ink/85"
        >
          {t.cart.startShopping}
        </Link>
      </div>
    );
  }

  if (!items) {
    return (
      <div className={`mt-8 ${grid}`} aria-busy>
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div className="aspect-[3/4] animate-pulse bg-line/60" />
            <div className="mt-3 h-3 w-3/4 animate-pulse bg-line/60" />
          </div>
        ))}
      </div>
    );
  }

  // Keep cards for items still saved (unsaving hides them immediately)
  const shown = items.filter((p) => wishlist.includes(p.id));
  return (
    <div className="mt-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-ink/55">{shown.length === 1 ? "1 item" : `${shown.length} items`}</p>
      <ul className={`mt-4 ${grid}`}>
        {shown.map((p) => (
          <li key={p.id} className="relative">
            <ProductCard p={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
