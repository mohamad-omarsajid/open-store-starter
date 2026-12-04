"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { store } from "@/config/store";
import { t } from "@/config/strings";
import type { ProductArtSpec } from "@/data/types";
import { ProductArt } from "./product-art";
import { useMoney } from "./price";
import { useStore } from "./store-provider";

type QuoteLine =
  | { variantId: string; available: false; product?: undefined }
  | {
      variantId: string;
      available: boolean;
      qty: number;
      requested: number;
      unitPrice: number;
      compareAt?: number;
      lineTotal: number;
      stock: number;
      variantLabel: string;
      product: { slug: string; name: string; brand: string; art: ProductArtSpec; optionName: string };
    };

type Quote = { lines: QuoteLine[]; subtotal: number; shipping: number; total: number };

const label = "text-[11px] uppercase tracking-[0.12em] text-ink/55";
const blackButton =
  "inline-flex h-12 items-center justify-center bg-ink px-8 text-[12px] font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-ink/85";

export function CartView() {
  const { cart, ready, setQty, removeLine } = useStore();
  const money = useMoney();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState(false);

  // Ask the server to price the cart whenever it changes: at once the first time, then a
  // quarter of a second after the last +/- click (not one request per click).
  const priced = useRef(false);
  useEffect(() => {
    if (!ready || cart.length === 0) return;
    const ctrl = new AbortController();
    const delay = priced.current ? 250 : 0;
    priced.current = true;
    const t = setTimeout(() => {
      fetch("/api/cart/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lines: cart.map(({ variantId, qty }) => ({ variantId, qty })) }),
        signal: ctrl.signal,
      })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((q: Quote) => {
          setQuote(q);
          setError(false);
        })
        .catch((e) => {
          if (e?.name !== "AbortError") setError(true);
        });
    }, delay);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [cart, ready]);

  if (!ready || (cart.length > 0 && !quote && !error)) {
    return (
      <div className="mt-8 grid gap-px border-y border-line" aria-busy>
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-4 py-5">
            <div className="aspect-[3/4] w-24 animate-pulse bg-line/60 sm:w-28" />
            <div className="flex-1 space-y-2 pt-1">
              <div className="h-3 w-1/2 animate-pulse bg-line/60" />
              <div className="h-3 w-1/4 animate-pulse bg-line/60" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mt-8 border border-line px-6 py-14 text-center sm:py-20">
        <svg viewBox="0 0 24 24" className="mx-auto h-9 w-9" aria-hidden>
          <path d="M5 8h14l-1 12H6z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
        <h2 className="mt-5 text-[15px] font-semibold uppercase tracking-[0.12em]">Your bag is empty</h2>
        <p className="mx-auto mt-3 max-w-sm text-[14px] text-ink/65">{t.cart.emptyBody}</p>
        <Link href="/shop" className={`mt-8 ${blackButton}`}>
          {t.cart.startShopping}
        </Link>
      </div>
    );
  }

  if (error || !quote) {
    return <p className="mt-8 border border-line p-6 text-[14px]">We couldn&apos;t price your bag. Check your connection and reload the page.</p>;
  }

  const toFree = store.freeShippingOver - quote.subtotal;
  const progress = Math.min(100, (quote.subtotal / store.freeShippingOver) * 100);
  const count = quote.lines.reduce((n, l) => n + (l.product ? l.requested : 0), 0);

  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-14">
      <div>
        <p className={`${label} pb-3`}>{count === 1 ? "1 item" : `${count} items`}</p>
        <ul className="divide-y divide-line border-y border-line">
          {quote.lines.map((l) => {
            if (!l.product) {
              return (
                <li key={l.variantId} className="flex items-center justify-between gap-4 py-5 text-[14px] text-ink/65">
                  {t.cart.unavailable}
                  <button
                    type="button"
                    onClick={() => removeLine(l.variantId)}
                    className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink underline underline-offset-4"
                  >
                    {t.cart.remove}
                  </button>
                </li>
              );
            }
            const sale = l.compareAt && l.compareAt > l.unitPrice;
            // The bag on this device is the source of truth for quantity, so quick +/- clicks all count
            // (the price check follows a moment later).
            const qty = cart.find((c) => c.variantId === l.variantId)?.qty ?? l.requested;
            return (
              <li key={l.variantId} className="flex gap-4 py-5 sm:gap-6">
                <Link
                  href={`/product/${l.product.slug}`}
                  className="relative aspect-[3/4] w-24 shrink-0 overflow-hidden sm:w-28"
                  style={{ background: l.product.art.panel }}
                  aria-label={l.product.name}
                >
                  <ProductArt art={l.product.art} brand={l.product.brand} cover sizes="112px" className="absolute inset-0 h-full w-full" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={label}>{l.product.brand}</p>
                      <Link
                        href={`/product/${l.product.slug}`}
                        className="mt-1 block text-[13px] font-semibold uppercase leading-snug tracking-[0.04em] hover:underline"
                      >
                        {l.product.name}
                      </Link>
                      <p className="mt-1 text-[12px] text-ink/65">
                        {l.product.optionName}: {l.variantLabel}
                      </p>
                      <p className="mt-1 text-[12px]">
                        <span className={sale ? "text-alert-ink" : "text-ink/65"}>{money(l.unitPrice)}</span>
                        {sale ? (
                          <s className="ml-2 text-ink/45">
                            <span className="sr-only">was </span>
                            {money(l.compareAt!)}
                          </s>
                        ) : null}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-[13px] font-semibold">{money(l.lineTotal)}</p>
                  </div>
                  {!l.available ? (
                    <p className="mt-2 text-[12px] font-semibold text-alert-ink">{t.product.outOfStock}</p>
                  ) : l.qty < l.requested ? (
                    <p className="mt-2 text-[12px] font-semibold text-alert-ink">Only {l.stock} available, quantity reduced</p>
                  ) : null}
                  <div className="mt-auto flex items-center justify-between gap-3 pt-3">
                    <div className="flex h-9 items-center border border-line" role="group" aria-label={`${t.product.quantity}: ${l.product.name}`}>
                      <button
                        type="button"
                        className="grid h-full w-9 place-items-center hover:bg-accent-soft disabled:text-ink/25 disabled:hover:bg-transparent"
                        disabled={qty <= 1}
                        onClick={() => setQty(l.variantId, qty - 1)}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-[13px] font-semibold tabular-nums" aria-live="polite">
                        {qty}
                      </span>
                      <button
                        type="button"
                        className="grid h-full w-9 place-items-center hover:bg-accent-soft disabled:text-ink/25 disabled:hover:bg-transparent"
                        disabled={qty >= Math.min(20, l.stock)}
                        onClick={() => setQty(l.variantId, qty + 1)}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(l.variantId)}
                      className="py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/60 underline underline-offset-4 hover:text-ink"
                    >
                      {t.cart.remove}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="border border-line p-5 sm:p-6 lg:sticky lg:top-[calc(var(--header-h)+24px)]" aria-label="Order summary">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em]">Order summary</h2>
        <div className="mt-5">
          <p className="text-[12px]">{toFree > 0 ? t.cart.toFree(money(toFree)) : t.cart.gotFree}</p>
          <div className="mt-2 h-0.5 bg-line" aria-hidden>
            <div className="h-full bg-ink transition-[width] duration-500 ease-[var(--ease-soft)]" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <dl className="mt-6 space-y-2.5 text-[13px]">
          <div className="flex justify-between">
            <dt className="text-ink/65">{t.cart.subtotal}</dt>
            <dd className="font-semibold">{money(quote.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink/65">{t.cart.shipping}</dt>
            <dd className="font-semibold">{quote.shipping === 0 ? t.cart.free : money(quote.shipping)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-4 text-[15px] font-semibold uppercase tracking-[0.08em]">
            <dt>{t.cart.total}</dt>
            <dd>{money(quote.total)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-[12px] text-ink/55">{t.cart.couponSoon}</p>
        <Link href="/checkout" className={`mt-6 w-full ${blackButton}`}>
          {t.cart.checkout}
        </Link>
        <Link
          href="/shop"
          className="mt-3 block text-center text-[11px] font-semibold uppercase tracking-[0.12em] underline underline-offset-4 hover:text-ink/60"
        >
          Continue shopping
        </Link>
        <p className="mt-5 text-[12px] text-ink/55">{t.cart.serverNote}</p>
      </aside>
    </div>
  );
}
