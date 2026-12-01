import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { loadSite, loadTaxonomy, type Taxonomy } from "@/components/site-data";
import type { AudienceId, CategoryId } from "@/config/store";
import { t } from "@/config/strings";
import { allBrands, didYouMean, listProducts, popular } from "@/lib/catalog";
import { parseFilters, toQuery, type FilterState } from "@/lib/filters";
import { ProductCard } from "@/components/product-card";
import { FilterSheet } from "@/components/filter-sheet";
import { SortSelect } from "@/components/sort-select";
import { Money } from "@/components/price";

export const metadata: Metadata = { title: "Shop" };

const itemCount = (n: number) => (n === 1 ? "1 item" : `${n} items`);

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <Suspense fallback={<ShopSkeleton />}>
      <Shop searchParams={searchParams} />
    </Suspense>
  );
}

function ShopSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-8 sm:px-6 sm:pt-12" aria-busy>
      <div className="h-8 w-56 animate-pulse bg-line/70" />
      <div className="mt-3 h-3 w-20 animate-pulse bg-line/70" />
      <div className="mt-8 h-12 border-y border-line" />
      <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i}>
            <div className="aspect-[3/4] animate-pulse bg-line/60" />
            <div className="mt-3 h-3 w-3/4 animate-pulse bg-line/60" />
            <div className="mt-2 h-3 w-1/3 animate-pulse bg-line/60" />
          </div>
        ))}
      </div>
    </div>
  );
}

type Active = { label: string; href: string; node?: React.ReactNode };

function activeFilters(f: FilterState, tax: Taxonomy): Active[] {
  const { categories, ranges: stages } = tax;
  const out: Active[] = [];
  const without = (patch: Partial<FilterState>) => `/shop${toQuery({ ...f, ...patch })}`;
  if (f.q) out.push({ label: `“${f.q}”`, href: without({ q: undefined }) });
  if (f.cat) out.push({ label: categories.find((c) => c.id === f.cat)?.label ?? f.cat, href: without({ cat: undefined }) });
  for (const b of f.brands) out.push({ label: b, href: without({ brands: f.brands.filter((x) => x !== b) }) });
  for (const s of f.stages) out.push({ label: stages.find((x) => x.id === s)?.label ?? s, href: without({ stages: f.stages.filter((x) => x !== s) }) });
  if (f.min || f.max) {
    const label = "Price";
    const node =
      f.min && f.max ? (
        <>
          <Money value={f.min * 100} />–<Money value={f.max * 100} />
        </>
      ) : f.max ? (
        <>
          Under <Money value={f.max * 100} />
        </>
      ) : (
        <>
          Over <Money value={(f.min ?? 0) * 100} />
        </>
      );
    out.push({ label, node, href: without({ min: undefined, max: undefined }) });
  }
  if (f.rating) out.push({ label: `${f.rating}★ and up`, href: without({ rating: undefined }) });
  if (f.stock) out.push({ label: t.shop.quick.stock, href: without({ stock: false }) });
  if (f.sale) out.push({ label: t.shop.quick.sale, href: without({ sale: false }) });
  return out;
}

async function Shop({ searchParams }: { searchParams: PageProps<"/shop">["searchParams"] }) {
  const f = parseFilters(await searchParams);
  const [items, brands, tax, site] = await Promise.all([listProducts(f), allBrands(), loadTaxonomy(), loadSite()]);
  const { departments: audiences, categories } = tax;
  const active = activeFilters(f, tax);
  const col = audiences.find((a) => a.id === f.pet);
  const cat = categories.find((c) => c.id === f.cat);

  // Sentence case in the source; the heading is uppercased by CSS.
  const title = f.q
    ? t.search.resultsFor(f.q)
    : cat
      ? [col?.label, cat.label.toLowerCase()].filter(Boolean).join(" ")
      : (col?.label ?? site.copy.allProductsTitle ?? "All products");

  const tabs = [{ id: undefined, label: "All" }, ...audiences.map((a) => ({ id: a.id, label: a.label }))];

  const chips: { key: string; label: string; on: boolean; href: string }[] = [
    ...categories.map((c) => ({
      key: c.id,
      label: c.label,
      on: f.cat === c.id,
      href: `/shop${toQuery({ ...f, cat: f.cat === c.id ? undefined : (c.id as CategoryId) })}`,
    })),
    { key: "sale", label: t.shop.quick.sale, on: f.sale, href: `/shop${toQuery({ ...f, sale: !f.sale })}` },
    { key: "stock", label: t.shop.quick.stock, on: f.stock, href: `/shop${toQuery({ ...f, stock: !f.stock })}` },
  ];

  const sheetCount =
    (f.cat ? 1 : 0) + f.brands.length + f.stages.length + (f.min || f.max ? 1 : 0) + (f.rating ? 1 : 0) + (f.stock ? 1 : 0) + (f.sale ? 1 : 0);

  return (
    <div className="pb-4">
      <div className="mx-auto max-w-[1440px] px-4 pb-6 pt-8 sm:px-6 sm:pb-8 sm:pt-12">
        <h1 className="font-display text-[clamp(1.6rem,3.6vw,2.6rem)] font-semibold uppercase leading-[1.05] tracking-[0.03em] break-words">
          {title}
        </h1>
        <p className="mt-2 text-[12px] uppercase tracking-[0.12em] text-ink/55" aria-live="polite">
          {itemCount(items.length)}
        </p>
      </div>

      {/* Toolbar: collection tabs, filter and sort, then category chips */}
      <div className="sticky top-[var(--header-h)] z-30 border-y border-line bg-surface">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          <div className="flex h-12 items-center justify-between gap-3">
            <nav aria-label="Collections" className="rail -my-1 min-w-0 overflow-x-auto py-1">
              <ul className="flex items-center gap-5 sm:gap-7">
                {tabs.map((a) => {
                  const on = f.pet === a.id;
                  return (
                    <li key={a.label} className="shrink-0">
                      <Link
                        href={`/shop${toQuery({ ...f, pet: a.id as AudienceId | undefined })}`}
                        scroll={false}
                        aria-current={on ? "page" : undefined}
                        className={`block border-b py-1 text-[12px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                          on ? "border-ink text-ink" : "border-transparent text-ink/55 hover:text-ink"
                        }`}
                      >
                        {a.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="flex shrink-0 items-center gap-5">
              <div className="hidden sm:block">
                <SortSelect state={f} />
              </div>
              <FilterSheet state={f} brands={brands} activeCount={sheetCount} />
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-line">
            <div className="rail -ml-4 min-w-0 flex-1 overflow-x-auto py-2.5 pl-4 pr-1 sm:ml-0 sm:px-0.5">
              <ul className="flex items-center gap-2">
                {chips.map((c) => (
                  <li key={c.key} className="shrink-0">
                    <Link
                      href={c.href}
                      scroll={false}
                      aria-current={c.on ? "true" : undefined}
                      className={`inline-flex h-8 items-center border px-3 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                        c.on ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink"
                      }`}
                    >
                      {c.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="shrink-0 sm:hidden">
              <SortSelect state={f} />
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        {active.length ? (
          <div className="flex flex-wrap items-center gap-2 pt-4">
            <span className="mr-1 text-[11px] uppercase tracking-[0.12em] text-ink/55">Filtered by</span>
            {active.map((a) => (
              <Link
                key={a.label}
                href={a.href}
                scroll={false}
                aria-label={t.shop.removeFilter(a.label)}
                className="inline-flex h-8 items-center gap-2 bg-accent pl-3 pr-2 text-[12px] font-medium transition-colors hover:bg-accent/70"
              >
                {a.node ?? a.label}
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden>
                  <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </Link>
            ))}
            <Link
              href={`/shop${toQuery({ pet: f.pet, sort: f.sort })}`}
              scroll={false}
              className="px-1 text-[11px] font-semibold uppercase tracking-[0.12em] underline underline-offset-4 hover:text-ink/60"
            >
              {t.shop.clearAll}
            </Link>
          </div>
        ) : null}

        {items.length ? (
          <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4">
            {items.map((p, i) => (
              <li key={p.id} className="relative">
                <ProductCard p={p} priority={i < 4} />
              </li>
            ))}
          </ul>
        ) : (
          <NoResults f={f} />
        )}
      </div>
    </div>
  );
}

async function NoResults({ f }: { f: FilterState }) {
  const deptLabel = f.pet ? (await loadTaxonomy()).departments.find((d) => d.id === f.pet)?.label : undefined;
  const [close, pop] = await Promise.all([f.q ? didYouMean(f.q) : Promise.resolve([] as string[]), popular(4)]);
  return (
    <section className="mt-6">
      <div className="border border-line px-6 py-12 text-center sm:py-16">
        <h2 className="font-display text-[15px] font-semibold uppercase tracking-[0.1em]">
          {f.q ? t.search.noneTitle(f.q) : t.shop.emptyTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-md text-[14px] text-ink/65">{f.q ? t.search.noneBody : t.shop.emptyBody}</p>
        {close.length ? (
          <div className="mt-6">
            <p className="text-[11px] uppercase tracking-[0.12em] text-ink/55">{t.search.didYouMean}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {close.map((w) => (
                <Link
                  key={w}
                  href={`/shop?q=${encodeURIComponent(w)}`}
                  className="inline-flex h-9 items-center border border-line px-4 text-[12px] font-semibold uppercase tracking-[0.1em] hover:border-ink"
                >
                  {w}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
        <Link
          href={`/shop${toQuery({ pet: f.pet })}`}
          className="mt-8 inline-flex h-11 items-center bg-ink px-7 text-[12px] font-semibold uppercase tracking-[0.14em] text-white hover:bg-ink/85"
        >
          {f.pet ? `Shop all ${deptLabel?.toLowerCase() ?? ""}` : "Shop all"}
        </Link>
      </div>
      <h2 className="mt-14 text-[13px] font-semibold uppercase tracking-[0.14em]">{t.search.popular}</h2>
      <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4">
        {pop.map((p) => (
          <li key={p.id} className="relative">
            <ProductCard p={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}
