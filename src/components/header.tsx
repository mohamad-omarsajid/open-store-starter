"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { currencies, type CurrencyCode } from "@/config/store";
import { t } from "@/config/strings";
import { AnnouncementBar } from "./announcement-bar";
import { SearchBox } from "./search-box";
import { useStore } from "./store-provider";
import { useSite, useTaxonomy } from "./site-context";

export function Logo({ className = "" }: { className?: string }) {
  const { brand } = useSite();
  return (
    <Link href="/" className={`font-display text-[1.6rem] font-extrabold uppercase leading-none tracking-[-0.04em] ${className}`} aria-label={`${brand.name} home`}>
      {brand.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo of unknown size/format
        <img src={brand.logoUrl} alt={brand.name} style={{ height: brand.logoHeight }} className="block w-auto max-w-[180px] object-contain" />
      ) : (
        brand.name
      )}
    </Link>
  );
}

function CountBadge({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ink px-1 text-[10px] font-bold text-white">
      {n > 99 ? "99+" : n}
    </span>
  );
}

const icon = "relative grid h-11 w-11 place-items-center transition-transform duration-200 hover:scale-[1.07]";

/** Slide-out menu: Men / Women / Juniors tabs, each with its categories. */
function MenuDrawer({ open, onClose, signedIn }: { open: boolean; onClose: () => void; signedIn: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { brand, navigation } = useSite();
  const { departments, categories } = useTaxonomy();
  const [picked, setTab] = useState<string | null>(null);
  const tab = picked ?? departments[0]?.id ?? "";
  const dept = departments.find((d) => d.id === tab);
  const q = (extra: string) => (tab ? `/shop?collection=${tab}${extra ? `&${extra}` : ""}` : `/shop${extra ? `?${extra}` : ""}`);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="Menu"
      className="m-0 h-dvh max-h-none w-[min(88vw,380px)] max-w-none border border-line bg-surface p-0 text-ink backdrop:bg-black/40 open:animate-drawer"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <span className="font-display text-xl font-extrabold uppercase tracking-[-0.04em]">{brand.name}</span>
          <button type="button" onClick={onClose} className={icon} aria-label="Close menu">
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {departments.length ? (
        <div role="tablist" aria-label="Shop for" className="flex border-b border-line">
          {departments.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={tab === a.id}
              onClick={() => setTab(a.id)}
              className={`h-12 flex-1 text-[13px] font-semibold uppercase tracking-[0.08em] transition-colors ${tab === a.id ? "border-b-2 border-ink" : "text-ink/50 hover:text-ink"}`}
            >
              {a.label}
            </button>
          ))}
        </div>
        ) : null}
        <nav aria-label={`${dept?.label ?? "Shop"} categories`} className="flex-1 overflow-y-auto px-5 py-4">
          <ul key={tab} className="animate-fade-up">
            <li>
              <Link href={q("sort=new")} onClick={onClose} className="flex h-12 items-center justify-between border-b border-line text-[15px] font-semibold">
                New in
              </Link>
            </li>
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={q(`cat=${c.id}`)} onClick={onClose} className="flex h-12 items-center justify-between border-b border-line text-[15px]">
                  {c.label}
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink/40" aria-hidden>
                    <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                  </svg>
                </Link>
              </li>
            ))}
            <li>
              <Link href={q("sale=1")} onClick={onClose} className="flex h-12 items-center border-b border-line text-[15px] font-semibold text-alert-ink">
                Sale
              </Link>
            </li>
            <li>
              <Link href={q("")} onClick={onClose} className="flex h-12 items-center text-[15px] underline underline-offset-4">
                Shop all{dept ? ` ${dept.label.toLowerCase()}` : ""}
              </Link>
            </li>
          </ul>
        </nav>
        <div className="grid gap-1 border-t border-line px-5 py-4 text-[14px]">
          {navigation.menuExtras.map((l) => (
            <Link key={l.href + l.label} href={l.href} onClick={onClose} className="py-2 font-semibold">
              {l.label}
            </Link>
          ))}
          <Link href={signedIn ? "/account" : "/signin"} onClick={onClose} className="py-2">
            {signedIn ? "Your account" : "Sign in / Create account"}
          </Link>
          <Link href="/track" onClick={onClose} className="py-2">Track an order</Link>
          <Link href="/wishlist" onClick={onClose} className="py-2">Wishlist</Link>
        </div>
      </div>
    </dialog>
  );
}

export function Header() {
  const { cartCount, wishlist, currency, setCurrency, ready } = useStore();
  const { navigation } = useSite();
  const headerRef = useRef<HTMLElement>(null);
  const [me, setMe] = useState<{ name: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);

  // Who is signed in (null for guests, or when accounts aren't connected).
  useEffect(() => {
    const ctrl = new AbortController();
    const load = () =>
      fetch("/api/me", { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setMe(d?.user ?? null))
        .catch(() => {});
    load();
    // Sign-in/out on the same page (e.g. at checkout) announces itself.
    window.addEventListener("store:auth", load);
    return () => {
      ctrl.abort();
      window.removeEventListener("store:auth", load);
    };
  }, []);

  // Publish the header height, so sticky bars below it never hard-code it.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--header-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Hide the header while scrolling down, bring it back on any scroll up
  // (0.3s slide). Stays put near the top and while the menu or search is open.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const h = headerRef.current?.offsetHeight ?? 64;
        if (Math.abs(y - last) > 6) {
          setHidden(y > last && y > h + 120);
          last = y;
        }
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const hide = hidden && !menu && !search;
  useEffect(() => {
    // Sticky bars below the header (shop filters, product info) move up with it.
    if (hide) document.documentElement.dataset.headerHidden = "1";
    else delete document.documentElement.dataset.headerHidden;
  }, [hide]);

  return (
    <>
      <AnnouncementBar />
      <header
        ref={headerRef}
        onFocusCapture={() => setHidden(false)}
        className={`sticky top-0 z-40 border-b border-line bg-surface transition-transform duration-300 ease-[var(--ease-soft)] ${hide ? "-translate-y-full" : ""}`}
      >
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
          {t.nav.skip}
        </a>
        <div className="mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-3 sm:px-6">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setMenu(true)} className={icon} aria-label="Open menu" aria-haspopup="dialog">
              <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
            <Logo className="ml-1 hidden sm:block" />
          </div>

          <div className="flex justify-center">
            <Logo className="sm:hidden" />
            <nav aria-label="Main" className="hidden sm:block">
              <ul className="flex items-center gap-7">
                {navigation.header.map((a) => (
                  <li key={a.href + a.label}>
                    <Link
                      href={a.href}
                      className="relative py-2 text-[13px] font-semibold uppercase tracking-[0.1em] after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-ink after:transition-transform after:duration-300 hover:after:scale-x-100"
                    >
                      {a.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="flex items-center justify-end">
            <SearchBox className="mr-2 hidden w-[220px] xl:block" />
            <button type="button" onClick={() => setSearch((s) => !s)} className={`${icon} xl:hidden`} aria-label="Search" aria-expanded={search} aria-controls="header-search">
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
                <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
            <label className="relative hidden md:block">
              <span className="sr-only">{t.currency}</span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="h-10 cursor-pointer appearance-none bg-transparent pl-2 pr-6 text-[13px] font-semibold uppercase tracking-[0.06em] hover:opacity-60"
              >
                {(Object.keys(currencies) as CurrencyCode[]).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <svg viewBox="0 0 12 12" className="pointer-events-none absolute right-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2" aria-hidden>
                <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              </svg>
            </label>
            <Link href={me ? "/account" : "/signin"} className={`${icon} hidden sm:grid`} aria-label={me ? `Your account, ${me.name}` : t.nav.account}>
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
                <circle cx="12" cy="8.5" r="3.8" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </Link>
            <Link href="/wishlist" className={`${icon} hidden sm:grid`} aria-label={`${t.nav.wishlist}${ready && wishlist.length ? `, ${wishlist.length} items` : ""}`}>
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
                <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.6 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
              {ready ? <CountBadge n={wishlist.length} /> : null}
            </Link>
            <Link href="/cart" data-cart-icon className={icon} aria-label={`${t.nav.cart}${ready && cartCount ? `, ${cartCount} items` : ""}`}>
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
                <path d="M5 8h14l-1 12H6L5 8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M9 10V7a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              {ready ? <CountBadge n={cartCount} /> : null}
            </Link>
          </div>
        </div>
        {search ? (
          <div id="header-search" className="animate-fade-up border-t border-line px-4 py-3 sm:px-6 xl:hidden">
            <SearchBox className="mx-auto max-w-[720px]" />
          </div>
        ) : null}
      </header>
      <MenuDrawer open={menu} onClose={() => setMenu(false)} signedIn={Boolean(me)} />
    </>
  );
}
