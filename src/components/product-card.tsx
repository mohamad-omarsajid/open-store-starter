"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { ProductCardData } from "@/data/types";
import { t } from "@/config/strings";
import { ProductArt } from "./product-art";
import { Price } from "./price";
import { WishlistButton } from "./wishlist-button";
import { useTaxonomy } from "./site-context";
import { useStoreActions } from "./store-provider";

const SIZES = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw";

export function StockNote({ total, lowest }: { total: number; lowest: number }) {
  if (total === 0) return <span className="bg-ink px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-white">{t.product.outOfStock}</span>;
  if (lowest <= 5)
    return <span className="bg-white px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">{t.product.lowStock(lowest)}</span>;
  return null;
}

/**
 * Fashion product card: a tall photo that zooms slightly on hover, a
 * "choose options" bar that slides up, then name, category and price below.
 * `morph` is accepted for older call sites and ignored (no page morphs now).
 */
export function ProductCard({ p, priority = false }: { p: ProductCardData; morph?: boolean; priority?: boolean }) {
  const out = p.totalStock === 0;
  const { categories } = useTaxonomy();
  const cat = categories.find((c) => c.id === p.category)?.label ?? "";
  // The hover photo loads only once a mouse actually reaches the card (never on phones).
  const [hovered, setHovered] = useState(false);

  return (
    <article
      className="pcard group relative flex flex-col"
      onPointerEnter={p.art.photo2 && !hovered ? (e) => e.pointerType === "mouse" && setHovered(true) : undefined}
    >
      <div className="r-card relative aspect-[3/4] overflow-hidden bg-panel">
        <Link href={`/product/${p.slug}`} className="absolute inset-0" tabIndex={-1} aria-hidden>
          {/* Hover: if the product has a hover photo, it fades in over the main one (0.5s). The card itself grows; see .pcard in globals.css. */}
          <ProductArt
            art={p.art}
            brand={p.brand}
            cover
            priority={priority}
            sizes={SIZES}
            className={`absolute inset-0 h-full w-full transition-opacity duration-500 ease-in-out ${p.art.photo2 ? "group-hover:opacity-0" : ""} ${out ? "opacity-60" : ""}`}
          />
          {p.art.photo2 && hovered ? (
            <span className="absolute inset-0 opacity-0 transition-opacity duration-500 ease-in-out group-hover:opacity-100" aria-hidden>
              <Image src={p.art.photo2} alt="" fill sizes={SIZES} loading="lazy" className="object-cover" />
            </span>
          ) : null}
        </Link>
        <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-col items-start gap-1">
          <StockNote total={p.totalStock} lowest={p.lowestStock} />
          {p.savePct > 0 && !out ? (
            <span className="bg-alert-ink px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-white">−{p.savePct}%</span>
          ) : null}
        </div>
        <WishlistButton productId={p.id} productName={p.name} className="absolute right-1.5 top-1.5 z-10" />
        {!out ? <QuickAdd p={p} /> : null}
      </div>
      <div className="mt-3 flex flex-col gap-1 pr-1">
        <h3 className="text-[13px] font-semibold uppercase leading-snug tracking-[0.03em]">
          <Link href={`/product/${p.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {p.name}
          </Link>
        </h3>
        <p className="text-[11px] uppercase tracking-[0.06em] text-ink/55">{cat}</p>
        <Price value={p.fromPrice} compareAt={p.compareAt} className="text-[13px] font-semibold" />
        <span className="mt-1 box-content h-2.5 w-2.5 rounded-full border border-[rgb(0_0_0/0.2)]" style={{ background: p.art.color }} aria-hidden />
      </div>
    </article>
  );
}

const BAR =
  "absolute inset-x-2.5 bottom-2.5 z-10 translate-y-[calc(100%+12px)] bg-white/95 opacity-0 transition-[transform,opacity] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus-within:translate-y-0 focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100";
const CAPS = "text-[12px] font-semibold uppercase tracking-[0.1em]";

/**
 * The bar that slides up on hover (or keyboard focus): pick a size and it goes
 * straight into the bag. Sold-out sizes are shown crossed out and can't be picked.
 */
function QuickAdd({ p }: { p: ProductCardData }) {
  const { addToCart, showToast } = useStoreActions();
  const opts = p.options ?? [];
  // "Size", "Colour", "Volume"... A product without a named option just says "Choose".
  const named = p.optionName && p.optionName !== "Option" ? p.optionName : "";
  const add = (o: { id: string; label: string }) => {
    addToCart({ productId: p.id, variantId: o.id, qty: 1 });
    showToast({
      title: "Added to bag",
      body: opts.length > 1 ? `${p.name}, ${named ? named.toLowerCase() + " " : ""}${o.label}` : p.name,
      href: "/cart",
      action: "View bag",
    });
  };

  if (!opts.length || opts.length > 12) {
    return (
      <Link href={`/product/${p.slug}`} className={`${BAR} grid h-10 place-items-center ${CAPS}`} aria-label={`${t.product.chooseOption}: ${p.name}`}>
        Choose options
      </Link>
    );
  }
  if (opts.length === 1) {
    return (
      <button type="button" onClick={() => add(opts[0])} className={`${BAR} h-10 transition-colors hover:bg-ink hover:text-white ${CAPS}`}>
        Add to bag<span className="sr-only">: {p.name}</span>
      </button>
    );
  }
  return (
    <div role="group" aria-label={`Add ${p.name} to bag, choose ${named ? "a " + named.toLowerCase() : "an option"}`} className={`${BAR} px-2 pb-2 pt-1.5`}>
      <p className={`text-center text-[11px] text-ink/60 ${CAPS}`} aria-hidden>
        {named ? `Choose ${named.toLowerCase()}` : "Quick add"}
      </p>
      <ul className="mt-1 flex flex-wrap justify-center gap-1">
        {opts.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              disabled={!o.inStock}
              onClick={() => add(o)}
              aria-label={`${named ? named + " " : ""}${o.label}${o.inStock ? "" : ", sold out"}`}
              className="h-8 min-w-8 max-w-[11rem] truncate px-1.5 text-[12px] font-semibold transition-colors hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:text-ink/35 disabled:line-through disabled:hover:bg-transparent"
            >
              {o.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
