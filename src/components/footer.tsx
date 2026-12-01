import Link from "next/link";
import { Newsletter } from "./newsletter";
import { loadSite, loadTaxonomy } from "./site-data";
import { listFooterPages } from "@/server/pages/cached";

/** Footer: every text, link and column is set in /admin → Appearance → Navigation & footer. */
export async function Footer() {
  const [site, tax, pages] = await Promise.all([loadSite(), loadTaxonomy(), listFooterPages()]);
  const { footer, brand } = site;
  const cols = footer.columns.filter((c) => c.links.length);
  const navCount = cols.length + (tax.categories.length ? 1 : 0) + (pages.length ? 1 : 0);

  return (
    <footer className="mt-24 border-t border-line bg-surface">
      {footer.perks.length ? (
        <ul
          className="mx-auto grid max-w-[1440px] grid-cols-2 gap-px border-b border-line bg-line sm:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]"
          style={{ ["--n" as string]: Math.min(footer.perks.length, 4) }}
        >
          {footer.perks.map((p) => (
            <li key={p.title} className="bg-surface px-4 py-6 text-center sm:px-6">
              <p className="text-[12px] font-semibold uppercase tracking-[0.1em]">{p.title}</p>
              <p className="mt-1 text-[13px] text-ink/60">{p.body}</p>
            </li>
          ))}
        </ul>
      ) : null}

      <div
        className="mx-auto grid max-w-[1440px] grid-cols-2 gap-10 px-4 py-14 sm:px-6 md:[grid-template-columns:1.5fr_repeat(var(--n),minmax(0,1fr))]"
        style={{ ["--n" as string]: Math.max(navCount, 1) }}
      >
        <div className="col-span-2 md:col-span-1">
          <p className="font-display text-3xl font-extrabold uppercase tracking-[-0.04em]">{brand.name}</p>
          {footer.about ? <p className="mt-3 max-w-xs text-[14px] text-ink/65">{footer.about}</p> : null}
          {footer.showNewsletter ? <Newsletter title={footer.newsletterTitle} /> : null}
          {footer.social.length ? (
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold">
              {footer.social.map((s) => (
                <li key={s.href}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {tax.categories.length ? (
          <nav aria-label="Categories">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em]">Categories</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-ink/70">
              {tax.categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/shop?cat=${c.id}`} className="hover:text-ink hover:underline">{c.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {pages.length ? (
          <nav aria-label="Information">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em]">Information</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-ink/70">
              {pages.map((pg) => (
                <li key={pg.slug}>
                  <Link href={`/pages/${pg.slug}`} className="hover:text-ink hover:underline">{pg.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {cols.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em]">{col.title}</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-ink/70">
              {col.links.map((l) => (
                <li key={l.href + l.label}>
                  {l.href.startsWith("/") ? (
                    <Link href={l.href} className="hover:text-ink hover:underline">{l.label}</Link>
                  ) : (
                    <a href={l.href} className="hover:text-ink hover:underline">{l.label}</a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1440px] px-4 py-5 text-[12px] text-ink/55 sm:px-6">
          © {brand.name}. {footer.copyright}
        </p>
      </div>
    </footer>
  );
}
