import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { store } from "@/config/store";
import { loadSite, loadTaxonomy } from "@/components/site-data";
import { WriteReview } from "@/components/product/write-review";
import { RecordView, RecentlyViewed } from "@/components/recently-viewed";
import { t } from "@/config/strings";
import { allSlugs, getProduct, related } from "@/lib/catalog";
import { BuyBox } from "@/components/buy-box";
import { Stars } from "@/components/stars";
import { ProductCard } from "@/components/product-card";
import { Money } from "@/components/price";
import { ProductGallery } from "@/components/product/product-gallery";
import { InfoSection } from "@/components/product/info-section";

export async function generateStaticParams() {
  return (await allSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return {};
  // SEO fields set on the product in the admin win; otherwise name and summary.
  const seo = (p as { seo?: { title: string | null; description: string | null; keywords: string | null } }).seo;
  const keywords = seo?.keywords?.split(",").map((k) => k.trim()).filter(Boolean);
  return { title: seo?.title || p.name, description: seo?.description || p.summary, keywords: keywords?.length ? keywords : undefined };
}

/**
 * Product pages are prebuilt for every slug, so navigation waits for the real
 * page (no skeleton).
 */
export const instant = false;

const capitalise = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export default async function ProductPage({ params }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) notFound();

  const [more, tax, site] = await Promise.all([related(p, 4), loadTaxonomy(), loadSite()]);
  // Fall back gracefully if a category/department was renamed or removed in the admin.
  const cat = tax.categories.find((c) => c.id === p.category) ?? { id: p.category, label: p.category };
  const col = tax.departments.find((a) => a.id === p.audience[0]) ?? { id: p.audience[0] ?? "", label: p.audience[0] ?? "Shop" };
  const stages = tax.ranges;
  const dist = [5, 4, 3, 2, 1].map((s) => ({
    s,
    n: p.reviews.filter((r) => r.rating === s).length,
  }));
  const colourName = p.keywords[0] ? capitalise(p.keywords[0]) : undefined;
  const stageLabel = p.stages.map((s) => stages.find((x) => x.id === s)?.label).filter(Boolean)[0];

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      brand: { "@type": "Brand", name: p.brand },
      description: p.description,
      sku: p.variants[0].sku,
      aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating, reviewCount: p.reviewCount },
      offers: p.variants.map((v) => ({
        "@type": "Offer",
        sku: v.sku,
        price: (v.price / 100).toFixed(2),
        priceCurrency: "GBP",
        availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: site.brand.name, item: "/" },
        { "@type": "ListItem", position: 2, name: col.label, item: `/shop?collection=${col.id}` },
        { "@type": "ListItem", position: 3, name: cat.label, item: `/shop?collection=${col.id}&cat=${cat.id}` },
        { "@type": "ListItem", position: 4, name: p.name },
      ],
    },
  ];

  const crumb = "hover:text-ink";

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-6 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <nav aria-label="Breadcrumb" className="py-4 text-[11px] uppercase tracking-[0.12em]">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink/55">
          <li><Link href="/" className={crumb}>Home</Link></li>
          <li aria-hidden>/</li>
          <li><Link href={`/shop?collection=${col.id}`} className={crumb}>{col.label}</Link></li>
          <li aria-hidden>/</li>
          <li><Link href={`/shop?collection=${col.id}&cat=${cat.id}`} className={crumb}>{cat.label}</Link></li>
          <li aria-hidden className="hidden sm:list-item">/</li>
          <li aria-current="page" className="hidden max-w-[40ch] truncate text-ink sm:list-item">{p.name}</li>
        </ol>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_420px] xl:gap-16">
        <ProductGallery art={p.art} brand={p.brand} name={p.name} />

        <div className="min-w-0 lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
          <p className="text-[11px] uppercase tracking-[0.14em] text-ink/55">
            <Link href={`/shop?brand=${encodeURIComponent(p.brand)}`} className="hover:text-ink">
              {p.brand}
            </Link>
            {stageLabel ? <span> · {stageLabel}</span> : null}
          </p>
          <h1 className="mt-2 font-display text-[20px] font-semibold uppercase leading-snug tracking-[0.04em] sm:text-[22px]">{p.name}</h1>
          {p.reviewCount ? (
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-[12px] text-ink/60 hover:text-ink">
              <Stars rating={p.rating} className="h-3" />
              <span>
                {p.rating.toFixed(1)} · {t.product.reviews(p.reviewCount)}
              </span>
            </a>
          ) : null}

          <div className="mt-5">
            <BuyBox
              productId={p.id}
              productName={p.name}
              optionName={p.optionName}
              colour={{ name: colourName, swatch: p.art.color }}
              variants={p.variants.map(({ id, label, price, compareAt, stock, sku }) => ({ id, label, price, compareAt, stock, sku }))}
            />
          </div>

          <div className="mt-8 border-t border-line">
            <InfoSection title={t.product.details} open>
              <ul className="grid gap-1.5">
                {p.details.map((d) => (
                  <li key={d} className="flex gap-2.5">
                    <span className="mt-[0.7em] h-px w-2.5 shrink-0 bg-ink/40" aria-hidden />
                    {d}
                  </li>
                ))}
              </ul>
            </InfoSection>
            <InfoSection title="Description">
              <p className="text-ink">{p.summary}</p>
              <p className="mt-2">{p.description}</p>
            </InfoSection>
            <InfoSection title="Delivery & returns">
              <ul className="grid gap-1.5">
                <li>
                  Free delivery on orders over <Money value={store.freeShippingOver} />. Under that it&apos;s a flat <Money value={store.flatShipping} />.
                </li>
                <li>Order by 3pm on a weekday and it leaves the same day. You get a tracking number by email.</li>
                <li>
                  Cash on delivery on orders up to <Money value={store.codMaxOrder} />.
                </li>
                <li>
                  For returns and exchanges, email{" "}
                  <a href={`mailto:${store.supportEmail}`} className="underline underline-offset-2 hover:text-ink">
                    {store.supportEmail}
                  </a>
                  .
                </li>
              </ul>
            </InfoSection>
            <InfoSection id="reviews" title={`Reviews (${p.reviewCount})`}>
              <div className="flex items-center gap-3">
                <span className="font-display text-3xl font-semibold text-ink">{p.rating.toFixed(1)}</span>
                <div>
                  <Stars rating={p.rating} className="h-3.5" />
                  <p className="mt-0.5 text-[12px] text-ink/55">{t.product.reviews(p.reviewCount)}</p>
                </div>
              </div>
              {p.reviews.length ? (
                <>
                  <dl className="mt-4 grid gap-1 text-[12px]">
                    {dist.map(({ s, n }) => (
                      <div key={s} className="flex items-center gap-2">
                        <dt className="w-6 tabular-nums">{s}★</dt>
                        <dd className="h-1 flex-1 bg-line">
                          <span className="block h-full bg-ink" style={{ width: `${(n / p.reviews.length) * 100}%` }} />
                          <span className="sr-only">{n} reviews</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <ul className="mt-4 divide-y divide-line border-t border-line">
                    {p.reviews.map((r) => (
                      <li key={r.id} className="py-4">
                        <Stars rating={r.rating} className="h-3" />
                        <h3 className="mt-1.5 text-[13px] font-semibold text-ink">{r.title}</h3>
                        <p className="mt-1 whitespace-pre-line">{r.body}</p>
                        {r.photos?.length ? (
                          <ul className="mt-3 flex flex-wrap gap-2">
                            {r.photos.map((src) => (
                              <li key={src}>
                                <a href={src} target="_blank" rel="noopener noreferrer" className="r-card relative block h-20 w-20 overflow-hidden bg-panel">
                                  <Image src={src} alt={`Photo from ${r.author}`} fill sizes="80px" className="object-cover" />
                                </a>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <p className="mt-1.5 text-[11px] uppercase tracking-[0.1em] text-ink/50">
                          {r.author}
                          {r.verified !== false ? <> · {t.product.verified}</> : null} ·{" "}
                          {new Date(r.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                        </p>
                        {r.reply ? (
                          <div className="mt-3 border-l-2 border-ink pl-3">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink">Reply from {site.brand.name}</p>
                            <p className="mt-1 whitespace-pre-line">{r.reply}</p>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-3">{t.product.noReviews}</p>
              )}
              <WriteReview productId={p.id} productName={p.name} />
            </InfoSection>
          </div>
        </div>
      </div>

      {more.length ? (
        <section className="mt-16 border-t border-line pt-10 sm:mt-24" aria-labelledby="more-title">
          <h2 id="more-title" className="text-center text-[13px] font-semibold uppercase tracking-[0.16em]">
            You may also like
          </h2>
          <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4">
            {more.map((x) => (
              <li key={x.id} className="relative">
                <ProductCard p={x} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <RecentlyViewed title="Recently viewed" limit={4} excludeId={p.id} />
      <RecordView id={p.id} />
    </div>
  );
}
