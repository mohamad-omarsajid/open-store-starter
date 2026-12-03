import Link from "next/link";
import { BrandMark } from "./brand-mark";
import { Newsletter } from "./newsletter";
import { loadSite, loadTaxonomy } from "./site-data";
import { listFooterPages } from "@/server/pages/cached";
import { getStoreContact } from "@/server/site";

/** Small line icons (24px grid, stroke = currentColor). */
const paths = {
  truck: "M3 6h11v9H3zM14 9h4l3 3v3h-7M6.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  returns: "M4 9h11a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4",
  cash: "M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 10v4M18 10v4",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  check: "M5 12.5l4.5 4.5L19 7.5",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  phone: "M6.6 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.1 6.1l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  up: "M12 19V5M6 11l6-6 6 6",
} as const;

function Icon({ d, className = "h-5 w-5" }: { d: keyof typeof paths; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={paths[d]} />
    </svg>
  );
}

/** Picks an icon for a perk from its wording, so owners don't have to choose one. */
function perkIcon(text: string): keyof typeof paths {
  const t = text.toLowerCase();
  if (/cash|instal/.test(t)) return "cash";
  if (/deliver|shipping|dispatch|ship/.test(t)) return "truck";
  if (/return|exchange|refund/.test(t)) return "returns";
  if (/secure|safe|protect|checkout/.test(t)) return "lock";
  return "check";
}

/** Brand icons for the usual social sites; anything else shows its label. */
const social: { match: RegExp; name: string; d: string }[] = [
  { match: /instagram\./, name: "Instagram", d: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.2-1.6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" },
  { match: /facebook\.|fb\.com/, name: "Facebook", d: "M14 8.5V7c0-.8.5-1 1-1h2V3h-3c-2.8 0-4 1.8-4 4.2v1.3H8V12h2v9h4v-9h2.6l.4-3.5H14Z" },
  { match: /(^|\/\/|\.)(x|twitter)\.com/, name: "X", d: "M4 4h4.5l11.5 16h-4.5L4 4Zm15 0-6.3 7M5 20l6.3-7" },
  { match: /tiktok\./, name: "TikTok", d: "M14 3v11.5a3.5 3.5 0 1 1-3-3.46M14 3c.4 2.6 2 4.2 5 4.5" },
  { match: /youtube\.|youtu\.be/, name: "YouTube", d: "M3 8.5C3 6.6 4.6 5 6.5 5h11C19.4 5 21 6.6 21 8.5v7c0 1.9-1.6 3.5-3.5 3.5h-11C4.6 19 3 17.4 3 15.5v-7ZM10 9v6l5-3-5-3Z" },
  { match: /pinterest\./, name: "Pinterest", d: "M12 3a9 9 0 0 0-3.3 17.4c0-1 .1-2 .4-3l1.2-5s-.3-.7-.3-1.6c0-1.5.9-2.6 2-2.6.9 0 1.4.7 1.4 1.5 0 .9-.6 2.3-.9 3.6-.2 1 .6 1.9 1.6 1.9 1.9 0 3.3-2 3.3-4.9 0-2.5-1.8-4.3-4.4-4.3-3 0-4.8 2.3-4.8 4.6 0 .9.3 1.9.8 2.4" },
  { match: /linkedin\./, name: "LinkedIn", d: "M4 9h3.5v11H4V9Zm1.8-5.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM10 9h3.3v1.6c.5-.9 1.7-1.8 3.4-1.8 3.4 0 4.1 2.2 4.1 5.1V20h-3.5v-5.4c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9V20H10V9Z" },
];

const heading = "text-[12px] font-semibold uppercase tracking-[0.1em]";
const linkList = "mt-4 space-y-2.5 text-[14px] text-ink/70";
const linkCls = "transition-colors hover:text-ink";

/** Footer: every text, link and column is set in /admin → Appearance → Navigation & footer. */
export async function Footer() {
  const [site, tax, pages, contact] = await Promise.all([loadSite(), loadTaxonomy(), listFooterPages(), getStoreContact()]);
  const { footer, brand } = site;
  const cols = footer.columns.filter((c) => c.links.length);
  const navCount = cols.length + (tax.categories.length ? 1 : 0) + (pages.length ? 1 : 0);
  const phoneHref = contact.contactPhone.replace(/[^\d+]/g, "");

  return (
    <footer className="mt-24 border-t border-line bg-surface">
      {footer.perks.length ? (
        <ul
          className="mx-auto grid max-w-[1440px] grid-cols-2 gap-px border-b border-line bg-line sm:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]"
          style={{ ["--n" as string]: Math.min(footer.perks.length, 4) }}
        >
          {footer.perks.map((p) => (
            <li key={p.title} className="flex items-center gap-3 bg-surface px-4 py-5 sm:gap-3.5 sm:px-6 sm:py-6">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink sm:h-11 sm:w-11">
                <Icon d={perkIcon(p.title) === "check" ? perkIcon(p.body) : perkIcon(p.title)} />
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold">{p.title}</span>
                <span className="mt-0.5 block text-[13px] text-ink/60">{p.body}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div
        className="mx-auto grid max-w-[1440px] grid-cols-2 gap-x-8 gap-y-10 px-4 py-14 sm:px-6 md:[grid-template-columns:1.6fr_repeat(var(--n),minmax(0,1fr))]"
        style={{ ["--n" as string]: Math.max(navCount, 1) }}
      >
        <div className="col-span-2 md:col-span-1 md:pr-6">
          <Link href="/" className="inline-block font-display text-3xl font-extrabold uppercase leading-none tracking-[-0.04em]" aria-label={`${brand.name} home`}>
            <BrandMark brand={brand} />
          </Link>
          {footer.about ? <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-ink/65">{footer.about}</p> : null}

          {contact.supportEmail || contact.contactPhone || contact.address ? (
            <ul className="mt-5 space-y-2 text-[14px] text-ink/75">
              {contact.supportEmail ? (
                <li>
                  <a href={`mailto:${contact.supportEmail}`} className={`inline-flex items-center gap-2.5 ${linkCls}`}>
                    <Icon d="mail" className="h-4 w-4 shrink-0" />
                    {contact.supportEmail}
                  </a>
                </li>
              ) : null}
              {contact.contactPhone && phoneHref ? (
                <li>
                  <a href={`tel:${phoneHref}`} className={`inline-flex items-center gap-2.5 ${linkCls}`}>
                    <Icon d="phone" className="h-4 w-4 shrink-0" />
                    {contact.contactPhone}
                  </a>
                </li>
              ) : null}
              {contact.address ? (
                <li className="flex items-start gap-2.5">
                  <Icon d="pin" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="whitespace-pre-line">{contact.address}</span>
                </li>
              ) : null}
            </ul>
          ) : null}

          {footer.social.length ? (
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Follow us">
              {footer.social.map((s) => {
                const known = social.find((x) => x.match.test(s.href.toLowerCase()));
                return (
                  <li key={s.href}>
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.label || known?.name}
                      className={`grid h-10 place-items-center rounded-full border border-line text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white ${known ? "w-10" : "px-4 text-[13px] font-semibold"}`}
                    >
                      {known ? (
                        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d={known.d} />
                        </svg>
                      ) : (
                        s.label
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        {tax.categories.length ? (
          <nav aria-label="Categories">
            <h2 className={heading}>Categories</h2>
            <ul className={linkList}>
              {tax.categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/shop?cat=${c.id}`} className={linkCls}>{c.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {pages.length ? (
          <nav aria-label="Information">
            <h2 className={heading}>Information</h2>
            <ul className={linkList}>
              {pages.map((pg) => (
                <li key={pg.slug}>
                  <Link href={`/pages/${pg.slug}`} className={linkCls}>{pg.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {cols.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className={heading}>{col.title}</h2>
            <ul className={linkList}>
              {col.links.map((l) => (
                <li key={l.href + l.label}>
                  {l.href.startsWith("/") ? (
                    <Link href={l.href} className={linkCls}>{l.label}</Link>
                  ) : (
                    <a href={l.href} className={linkCls}>{l.label}</a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {footer.showNewsletter ? (
        <div className="border-t border-line">
          <div className="mx-auto grid max-w-[1440px] gap-4 px-4 py-8 sm:px-6 md:grid-cols-[1fr_minmax(0,420px)] md:items-end">
            <div>
              <p className="font-display text-xl font-bold tracking-[-0.02em]">{footer.newsletterTitle}</p>
              <p className="mt-1 text-[14px] text-ink/60">New drops and offers in your inbox. No spam; unsubscribe any time.</p>
            </div>
            <Newsletter title="Your email" compact />
          </div>
        </div>
      ) : null}

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-5 text-[12px] text-ink/55 sm:px-6">
          <p>
            © {brand.name}. {footer.copyright}
          </p>
          <a href="#top" className={`inline-flex items-center gap-1.5 font-semibold ${linkCls}`}>
            <Icon d="up" className="h-3.5 w-3.5" />
            Back to top
          </a>
        </div>
      </div>
    </footer>
  );
}
