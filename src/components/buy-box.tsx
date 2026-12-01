"use client";

import { useState } from "react";
import { store } from "@/config/store";
import { useSite } from "./site-context";
import { t } from "@/config/strings";
import type { Variant } from "@/data/types";
import { Price, useMoney } from "./price";
import { useStore } from "./store-provider";
import { WishlistButton } from "./wishlist-button";

/**
 * Price, colour, option picker (size, colour, …) and the add button. Adds one of the chosen option;
 * the quantity can be changed in the bag.
 */
export function BuyBox({
  productId,
  productName,
  optionName,
  variants,
  colour,
}: {
  productId: string;
  productName: string;
  optionName: string;
  variants: Pick<Variant, "id" | "label" | "price" | "compareAt" | "stock" | "sku">[];
  colour?: { name?: string; swatch: string };
}) {
  const { addToCart, showToast } = useStore();
  const { copy } = useSite();
  const money = useMoney();
  const [vid, setVid] = useState(() => (variants.find((v) => v.stock > 0) ?? variants[0]).id);
  const v = variants.find((x) => x.id === vid)!;
  const out = v.stock === 0;
  const allOut = variants.every((x) => x.stock === 0);
  const savePct = v.compareAt && v.compareAt > v.price ? Math.round((1 - v.price / v.compareAt) * 100) : 0;

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-3">
        <Price value={v.price} compareAt={v.compareAt} className="text-[17px] font-semibold" />
        {savePct ? (
          <span className="bg-alert-ink px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white">−{savePct}%</span>
        ) : null}
      </div>

      {colour ? (
        <div className="mt-6 flex items-center gap-2.5 border-t border-line pt-5 text-[12px] uppercase tracking-[0.12em]">
          <span className="text-ink/55">Colour:</span>
          {colour.name ? <span className="font-semibold">{colour.name}</span> : null}
          <span className="ml-1 box-content h-3.5 w-3.5 rounded-full border border-[rgb(0_0_0/0.25)] bg-clip-content p-[2px]" style={{ background: colour.swatch }} aria-hidden />
        </div>
      ) : null}

      {variants.length > 1 ? (
        <fieldset className="mt-5">
          <legend className="mb-3 flex w-full items-baseline justify-between text-[12px] uppercase tracking-[0.12em]">
            <span>
              <span className="text-ink/55">{optionName}:</span> <span className="font-semibold">{v.label}</span>
            </span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => {
              const on = x.id === vid;
              const none = x.stock === 0;
              return (
                <label
                  key={x.id}
                  title={none ? `${x.label}: sold out` : undefined}
                  className={`relative grid h-11 min-w-[52px] place-items-center overflow-hidden border px-3 text-[13px] font-semibold uppercase tracking-[0.04em] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink ${
                    none
                      ? "cursor-not-allowed border-line text-ink/35"
                      : on
                        ? "cursor-pointer border-ink bg-ink text-white"
                        : "cursor-pointer border-line bg-surface hover:border-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="size"
                    value={x.id}
                    checked={on}
                    disabled={none}
                    onChange={() => setVid(x.id)}
                    className="sr-only"
                  />
                  <span className={none ? "line-through" : undefined}>{x.label}</span>
                  {none ? (
                    <>
                      <span className="sr-only">, sold out</span>
                      <svg className="pointer-events-none absolute inset-0 h-full w-full text-ink/25" preserveAspectRatio="none" viewBox="0 0 10 10" aria-hidden>
                        <path d="M0 10L10 0" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                      </svg>
                    </>
                  ) : null}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <p className={`mt-3 min-h-5 text-[12px] ${!out && v.stock <= 5 ? "font-semibold text-alert-ink" : "text-ink/55"}`} aria-live="polite">
        {out ? t.product.outOfStock : v.stock <= 5 ? t.product.lowStock(v.stock) : t.product.inStock}
      </p>

      <div className="mt-4 flex items-stretch gap-2">
        <button
          type="button"
          disabled={out}
          onClick={() => {
            addToCart({ productId, variantId: v.id, qty: 1 });
            showToast({
              title: "Added to bag",
              body: variants.length > 1 ? `${productName}, ${optionName.toLowerCase()} ${v.label}` : productName,
              href: "/cart",
              action: "View bag",
            });
          }}
          className="h-12 flex-1 bg-ink px-6 text-[13px] font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-ink/85 disabled:cursor-not-allowed disabled:bg-line disabled:text-ink/50"
        >
          {allOut ? "Sold out" : out ? `${optionName} sold out` : `${copy.addToBag} · ${money(v.price)}`}
        </button>
        <WishlistButton
          productId={productId}
          productName={productName}
          size="lg"
          className="shrink-0 border border-line hover:border-ink hover:opacity-100!"
        />
      </div>

      <ul className="mt-6 grid gap-2.5 border-t border-line pt-5 text-[13px] text-ink/75">
        <li className="flex gap-3">
          <svg viewBox="0 0 24 24" className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden>
            <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            <circle cx="7" cy="17.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="17" cy="17.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
          </svg>
          <span>{copy.deliveryNote}</span>
        </li>
        <li className="flex gap-3">
          <svg viewBox="0 0 24 24" className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden>
            <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            Questions about sizing or returns? Email{" "}
            <a href={`mailto:${store.supportEmail}`} className="underline underline-offset-2 hover:text-ink">
              {store.supportEmail}
            </a>
            .
          </span>
        </li>
        <li className="flex gap-3">
          <svg viewBox="0 0 24 24" className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden>
            <rect x="3" y="6" width="18" height="12" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="12" cy="12" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.4" />
          </svg>
          <span>Cash on delivery on orders up to {money(store.codMaxOrder)}.</span>
        </li>
      </ul>
    </div>
  );
}
