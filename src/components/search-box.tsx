"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { t } from "@/config/strings";
import type { ProductArtSpec } from "@/data/types";
import { ProductArt } from "./product-art";
import { Price } from "./price";
import { useSite } from "./site-context";

type Suggestion = {
  products: { slug: string; name: string; brand: string; art: ProductArtSpec; fromPrice: number }[];
  total: number;
  brands: string[];
  categories: { id: string; label: string }[];
};

const RECENT_KEY = "store:recent";

function loadRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function SearchBox({ initial = "", className = "" }: { initial?: string; className?: string }) {
  const { copy } = useSite();
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Suggestion | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);

  // Debounced suggestions (~300 ms, per BRD)
  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then(setData)
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const go = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {}
    setOpen(false);
    router.push(`/shop?q=${encodeURIComponent(clean)}`);
  };

  const showRecent = !q.trim() && recent.length > 0;
  const results = q.trim() && data ? data.products : [];
  const options: { key: string; href?: string; term?: string }[] = showRecent
    ? recent.map((r) => ({ key: `r-${r}`, term: r }))
    : results.map((p) => ({ key: p.slug, href: `/product/${p.slug}` }));

  const listId = `${id}-list`;
  const expanded = open && (showRecent || (q.trim().length > 0 && data !== null));

  return (
    <div ref={wrap} className={`relative ${className}`}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const opt = options[active];
          if (opt?.href) {
            setOpen(false);
            router.push(opt.href);
          } else go(opt?.term ?? q);
        }}
      >
        <label htmlFor={`${id}-input`} className="sr-only">
          {t.search.label}
        </label>
        <div className="flex h-11 items-center gap-2 border-b border-ink/25 bg-transparent pl-1 pr-1 transition-colors focus-within:border-b-2 focus-within:border-ink">
          <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-ink/50" aria-hidden>
            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            id={`${id}-input`}
            type="search"
            role="combobox"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
            autoComplete="off"
            value={q}
            placeholder={copy.searchPlaceholder || t.search.placeholder}
            onFocus={() => {
              setRecent(loadRecent());
              setOpen(true);
            }}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setActive(-1);
              if (!e.target.value.trim()) setData(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActive((a) => Math.min(options.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(-1, a - 1));
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            className="field-bare h-full min-w-0 flex-1 bg-transparent text-base md:text-[15px] placeholder:text-ink/45 [&::-webkit-search-cancel-button]:hidden"
          />
          {q ? (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setData(null);
              }}
              className="grid h-9 w-9 place-items-center rounded-full text-ink/50 hover:bg-surface"
              aria-label="Clear search"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>
      </form>

      {expanded ? (
        <div className="animate-fade absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden border border-line bg-surface shadow-[0_18px_40px_-20px_rgba(0,0,0,.25)]">
          {showRecent ? (
            <div className="p-3">
              <div className="flex items-center justify-between px-2 pb-2 text-sm font-semibold text-ink/60">
                <span>{t.search.recent}</span>
                <button
                  type="button"
                  className="rounded-full px-2 py-1 font-medium text-brand hover:bg-brand-soft"
                  onClick={() => {
                    setRecent([]);
                    try {
                      localStorage.removeItem(RECENT_KEY);
                    } catch {}
                  }}
                >
                  {t.search.clearRecent}
                </button>
              </div>
              <ul id={listId} role="listbox" aria-label={t.search.recent} className="flex flex-wrap gap-2 px-1">
                {recent.map((r, i) => (
                  <li key={r} id={`${id}-opt-${i}`} role="option" aria-selected={active === i}>
                    <button
                      type="button"
                      onClick={() => {
                        setQ(r);
                        go(r);
                      }}
                      className={`rounded-full border px-3.5 py-1.5 text-sm ${active === i ? "border-brand bg-brand-soft" : "border-line hover:border-ink/30"}`}
                    >
                      {r}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : data && data.total === 0 ? (
            <div className="p-5 text-sm">
              <p className="font-semibold">{t.search.noneTitle(q.trim())}</p>
              <p className="mt-1 text-ink/65">{t.search.noneBody}</p>
              <ul id={listId} role="listbox" aria-label={t.search.products} />
            </div>
          ) : data ? (
            <div className="p-2">
              <ul id={listId} role="listbox" aria-label={t.search.products}>
                {data.products.map((p, i) => (
                  <li key={p.slug} id={`${id}-opt-${i}`} role="option" aria-selected={active === i}>
                    <Link
                      href={`/product/${p.slug}`}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-3 rounded-2xl p-2 ${active === i ? "bg-surface" : "hover:bg-surface"}`}
                    >
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl" style={{ background: p.art.panel }}>
                        <ProductArt art={p.art} brand={p.brand} className="h-10 w-10" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                        <span className="block text-sm text-ink/60">{p.brand}</span>
                      </span>
                      <Price value={p.fromPrice} className="text-sm font-semibold" />
                    </Link>
                  </li>
                ))}
              </ul>
              {data.brands.length || data.categories.length ? (
                <div className="flex flex-wrap gap-2 border-t border-line px-2 pb-1 pt-3">
                  {data.categories.map((c) => (
                    <Link key={c.id} href={`/shop?cat=${c.id}`} onClick={() => setOpen(false)} className="rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand-deep">
                      {c.label}
                    </Link>
                  ))}
                  {data.brands.map((b) => (
                    <Link key={b} href={`/shop?brand=${encodeURIComponent(b)}`} onClick={() => setOpen(false)} className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium">
                      {b}
                    </Link>
                  ))}
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => go(q)}
                className="mt-1 w-full rounded-2xl px-3 py-3 text-left text-sm font-semibold text-brand hover:bg-brand-soft"
              >
                {t.search.seeAll(q.trim())} ({data.total})
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
