import Image from "next/image";
import Link from "next/link";
import { sectionSizeVars, type HomeSection, type SiteConfig } from "@/config/site";
import { deals, featured, listProducts, popular } from "@/lib/catalog";
import { RecentlyViewed } from "@/components/recently-viewed";
import { emptyFilters } from "@/lib/filters";
import type { AudienceId } from "@/config/store";
import { HeroSlider } from "@/components/hero-slider";
import { ProductTabs } from "@/components/product-tabs";
import { ProductCard } from "@/components/product-card";
import { loadSite, loadTaxonomy, type Taxonomy } from "@/components/site-data";
import type { ProductCardData } from "@/data/types";

const label = "text-[13px] font-semibold uppercase tracking-[0.12em]";
const h2 = "font-display text-[clamp(1.6rem,3vw,2.25rem)] font-semibold tracking-[-0.02em]";

/**
 * Home page, built from the sections set in /admin → Appearance → Home page
 * (order, visibility, titles, banner content). Departments and categories,
 * with their photos, come from the catalogue.
 */
export default async function Home() {
  const [site, tax] = await Promise.all([loadSite(), loadTaxonomy()]);
  const sections = site.homepage.filter((s) => s.enabled);
  return (
    <>
      {await Promise.all(
        sections.map((s) => (
          // Sizes set in /admin → Edit sections reach the section as CSS variables.
          <div key={s.id} style={sectionSizeVars(s) as React.CSSProperties}>
            <Section s={s} site={site} tax={tax} />
          </div>
        )),
      )}
    </>
  );
}

function Grid({ products }: { products: ProductCardData[] }) {
  return (
    <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 lg:grid-cols-4">
      {products.map((p) => (
        <li key={p.id}>
          <ProductCard p={p} />
        </li>
      ))}
    </ul>
  );
}

function RowHead({ id, title, href }: { id: string; title: string; href: string }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <h2 id={id} className={h2}>
        {title}
      </h2>
      <Link href={href} className={`border-b border-ink pb-0.5 ${label}`}>
        View all
      </Link>
    </div>
  );
}

async function Section({ s, site, tax }: { s: HomeSection; site: SiteConfig; tax: Taxonomy }) {
  const hid = `sec-${s.id}`;
  // Category / department tiles: the owner's tile height, else the normal photo shape.
  const tile = s.height ? "h-[var(--sec-h-m)] sm:h-[var(--sec-h)]" : s.type === "categories" ? "aspect-[3/4]" : "aspect-[4/5]";
  switch (s.type) {
    case "hero":
      return <HeroSlider slides={site.hero.slides} autoplay={site.hero.autoplay} intervalSeconds={site.hero.intervalSeconds} />;

    case "categories": {
      const cats = tax.categories.filter((c) => c.photo);
      if (!cats.length) return null;
      return (
        <section aria-labelledby={hid} className="pt-[var(--sec-gap-m,56px)] sm:pt-[var(--sec-gap,56px)]">
          <h2 id={hid} className={s.title ? `mx-auto mb-6 max-w-[var(--sec-w,1440px)] px-4 sm:px-6 ${h2}` : "sr-only"}>
            {s.title || "Shop by category"}
          </h2>
          <ul
            className="dim-row rail flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 sm:px-6 lg:mx-auto lg:grid lg:max-w-[var(--sec-w,1440px)] lg:overflow-visible lg:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]"
            style={{ ["--n" as string]: Math.min(cats.length, 6) }}
          >
            {cats.map((c) => (
              <li key={c.id} className="w-[42vw] shrink-0 snap-start sm:w-[30vw] lg:w-auto">
                <Link href={`/shop?cat=${c.id}`} className={`r-card group relative block overflow-hidden bg-panel ${tile}`}>
                  <Image src={c.photo!} alt="" fill sizes="(max-width: 640px) 42vw, (max-width: 1024px) 30vw, 16vw" className="object-cover" />
                  <span className="shade-up absolute inset-0 opacity-70" aria-hidden />
                  <span className={`photo-text absolute inset-x-0 bottom-4 px-2 text-center text-white ${label}`}>{c.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    case "departments": {
      const depts = tax.departments.filter((d) => d.photo);
      if (!depts.length) return null;
      return (
        <section aria-labelledby={hid} className="mx-auto max-w-[var(--sec-w,1440px)] px-4 pt-[var(--sec-gap-m,56px)] sm:px-6 sm:pt-[var(--sec-gap,56px)]">
          <h2 id={hid} className={s.title ? `mb-6 ${h2}` : "sr-only"}>
            {s.title || "Shop by department"}
          </h2>
          <ul className="dim-row grid gap-2 sm:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ ["--n" as string]: Math.min(depts.length, 4) }}>
            {depts.map((d) => (
              <li key={d.id}>
                <Link href={`/shop?collection=${d.id}`} className={`r-card group relative block overflow-hidden bg-panel ${tile}`}>
                  <Image src={d.photo!} alt="" fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover" />
                  <span className="shade-up absolute inset-0 opacity-60" aria-hidden />
                  <span className="photo-text absolute inset-x-0 bottom-6 flex flex-col items-center gap-3 text-white">
                    <span className="font-display text-3xl font-semibold tracking-[-0.02em]">{d.label}</span>
                    <span className={`border-b border-white pb-0.5 ${label}`}>Shop now</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    case "newIn": {
      const lists = await Promise.all(tax.departments.map((d) => listProducts({ ...emptyFilters, pet: d.id as AudienceId, sort: "new" })));
      const tabs = tax.departments
        .map((d, k) => ({ id: d.id, label: d.label, href: `/shop?collection=${d.id}&sort=new`, products: lists[k].slice(0, s.limit) }))
        .filter((t) => t.products.length);
      if (!tabs.length) {
        const all = (await listProducts({ ...emptyFilters, sort: "new" })).slice(0, s.limit);
        return (
          <section aria-labelledby={hid} className="mx-auto max-w-[var(--sec-w,1440px)] px-4 pt-[var(--sec-gap-m,80px)] sm:px-6 sm:pt-[var(--sec-gap,80px)]">
            <RowHead id={hid} title={s.title || "New in"} href="/shop?sort=new" />
            <Grid products={all} />
          </section>
        );
      }
      return <ProductTabs id={hid} title={s.title || "New in"} tabs={tabs} />;
    }

    case "recentlyViewed":
      return <RecentlyViewed title={s.title} limit={s.limit} />;

    case "sale":
    case "bestsellers":
    case "featured": {
      const products = s.type === "sale" ? await deals(s.limit) : s.type === "featured" ? await featured(s.limit) : await popular(s.limit);
      if (!products.length) return null;
      const fallback = s.type === "sale" ? "On sale" : s.type === "featured" ? "Featured" : "Best sellers";
      const href = s.type === "sale" ? "/shop?sale=1" : s.type === "featured" ? "/shop?featured=1" : "/shop";
      return (
        <section aria-labelledby={hid} className="mx-auto max-w-[var(--sec-w,1440px)] px-4 pt-[var(--sec-gap-m,80px)] sm:px-6 sm:pt-[var(--sec-gap,80px)]">
          <RowHead id={hid} title={s.title || fallback} href={href} />
          <Grid products={products} />
        </section>
      );
    }

    case "banner":
      return (
        <section
          aria-labelledby={hid}
          className={`mx-auto mt-[var(--sec-gap-m,80px)] grid max-w-[var(--sec-w,1440px)] items-stretch bg-panel sm:mt-[var(--sec-gap,80px)] sm:grid-cols-2 ${s.height ? "sm:min-h-[var(--sec-h)]" : ""}`}
        >
          {s.image ? (
            <div
              className={`relative ${s.height ? "h-[var(--sec-h-m)] sm:h-auto" : "aspect-[4/5] sm:aspect-auto sm:min-h-[560px]"} ${s.imageSide === "right" ? "sm:order-2" : ""}`}
            >
              <Image src={s.image} alt={s.imageAlt} fill sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />
            </div>
          ) : null}
          <div className={`flex flex-col justify-center px-6 py-12 sm:px-14 ${s.image ? "" : "sm:col-span-2 sm:items-center sm:text-center"}`}>
            {s.eyebrow ? <p className={`text-ink/55 ${label}`}>{s.eyebrow}</p> : null}
            <h2 id={hid} className="mt-3 max-w-[18ch] font-display text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.02] tracking-[-0.03em]">
              {s.title}
            </h2>
            {s.body ? <p className="mt-4 max-w-sm whitespace-pre-line text-[15px] text-ink/70">{s.body}</p> : null}
            {s.ctaLabel && s.ctaHref ? (
              <Link href={s.ctaHref} className={`r-ui mt-7 inline-flex h-12 w-fit items-center bg-ink px-8 text-white transition-opacity hover:opacity-80 ${label}`}>
                {s.ctaLabel}
              </Link>
            ) : null}
          </div>
        </section>
      );

    case "text":
      return (
        <section
          aria-labelledby={hid}
          className={`mx-auto max-w-[var(--sec-w,760px)] px-4 pt-[var(--sec-gap-m,80px)] text-center sm:px-6 sm:pt-[var(--sec-gap,80px)] ${
            s.height ? "flex min-h-[var(--sec-h-m)] flex-col items-center justify-center sm:min-h-[var(--sec-h)]" : ""
          }`}
        >
          {s.eyebrow ? <p className={`text-ink/55 ${label}`}>{s.eyebrow}</p> : null}
          <h2 id={hid} className={`mt-2 ${h2}`}>
            {s.title}
          </h2>
          {s.body ? <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-ink/70">{s.body}</p> : null}
          {s.ctaLabel && s.ctaHref ? (
            <Link href={s.ctaHref} className={`r-ui mt-7 inline-flex h-12 items-center border border-ink px-8 transition-colors hover:bg-ink hover:text-white ${label}`}>
              {s.ctaLabel}
            </Link>
          ) : null}
        </section>
      );

    default:
      return null;
  }
}
