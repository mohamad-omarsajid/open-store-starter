"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SignOutButton } from "../account/sign-out-button";
import { AdminModeProvider, AdminToaster } from "./form-kit";
import { a, navGroups } from "./strings";
import { Icon } from "./ui";

function isActive(path: string, href: string, exact = false) {
  return href === "/admin" || exact ? path === href : path === href || path.startsWith(`${href}/`);
}

function NavList({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  return (
    <div className="space-y-5">
      {navGroups.map((g) => (
        <div key={g.label}>
          <p className="mb-1 px-3.5 text-[11px] font-bold uppercase tracking-wider text-ink/45">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((n) => {
              const on = isActive(path, n.href);
              const exactOn = path === n.href || (n.children ? false : on);
              return (
                <li key={n.href}>
                  <Link
                    href={n.children ? n.children[0].href : n.href}
                    onClick={onNavigate}
                    aria-current={exactOn ? "page" : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-full px-3.5 text-[15px] font-semibold transition-colors ${
                      on && !n.children ? "bg-ink text-white" : on ? "text-ink" : "text-ink/75 hover:bg-surface hover:text-ink"
                    }`}
                  >
                    <Icon name={n.icon} className="h-5 w-5 shrink-0" />
                    <span className="flex-1">{n.label}</span>
                  </Link>
                  {n.children && on ? (
                    <ul className="mb-1 ml-[1.6rem] mt-0.5 space-y-0.5 border-l border-line pl-2">
                      {n.children.map((c) => {
                        const cOn = isActive(path, c.href, c.exact);
                        return (
                          <li key={c.href}>
                            <Link
                              href={c.href}
                              onClick={onNavigate}
                              aria-current={cOn ? "page" : undefined}
                              className={`flex min-h-9 items-center rounded-full px-3 text-sm font-semibold ${cOn ? "bg-ink text-white" : "text-ink/70 hover:bg-surface hover:text-ink"}`}
                            >
                              {c.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export type ShellBrand = { name: string; logoUrl: string | null };

function Brand({ brand }: { brand: ShellBrand }) {
  return (
    <Link href="/admin" className="flex items-center gap-2 rounded-full">
      {brand.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo of unknown size/format
        <img src={brand.logoUrl} alt="" className="h-9 w-9 rounded-xl object-contain" />
      ) : (
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand font-display text-lg font-bold text-white">
          {brand.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="leading-tight">
        <span className="block max-w-[150px] truncate font-display text-lg font-bold tracking-[-0.03em]">{brand.name}</span>
        <span className="block text-xs font-semibold uppercase tracking-wider text-ink/55">{a.title}</span>
      </span>
    </Link>
  );
}

function ViewStore({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[15px] font-semibold text-ink/80 hover:bg-surface hover:text-ink ${className}`}
    >
      <Icon name="external" className="h-5 w-5" />
      {a.viewStore}
    </Link>
  );
}

export function AdminShell({ mode, who, brand, children }: { mode: "preview" | "live"; who?: string; brand: ShellBrand; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);

  // The phone drawer is a modal <dialog>: focus is trapped, Esc closes it.
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <AdminModeProvider value={mode}>
      <AdminToaster>
        <div id="admin-shell" data-admin-shell className="min-h-dvh bg-surface lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Desktop sidebar */}
          <aside data-noprint className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-white px-4 py-5 lg:flex">
            <Brand brand={brand} />
            <nav aria-label={a.navLabel} className="-mx-1 mt-6 flex-1 overflow-y-auto px-1">
              <NavList path={path} />
            </nav>
            <div className="border-t border-line pt-3">
              {who ? <p className="truncate px-3.5 pb-2 text-sm text-ink/60">{who}</p> : null}
              <ViewStore />
              {mode === "live" ? (
                <Link
                  href="/admin/settings/security#password"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[15px] font-semibold text-ink/80 hover:bg-surface hover:text-ink"
                >
                  Change password
                </Link>
              ) : null}
              {mode === "live" ? (
                <SignOutButton className="inline-flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold text-ink/80 hover:bg-surface hover:text-ink disabled:opacity-60" />
              ) : null}
            </div>
          </aside>

          {/* Phone/tablet top bar */}
          <div data-noprint className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-2.5 lg:hidden">
            <Brand brand={brand} />
            <button
              ref={menuBtn}
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-line px-4 text-[15px] font-semibold"
            >
              <Icon name="menu" />
              {a.menu}
            </button>
          </div>

          <dialog
            ref={dialogRef}
            aria-label={a.navLabel}
            onClose={() => {
              setOpen(false);
              menuBtn.current?.focus();
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
            className="admin-drawer m-0 ml-auto h-dvh max-h-dvh w-[min(320px,86vw)] max-w-none bg-white p-0 backdrop:bg-ink/40 lg:hidden"
          >
            <div className="flex h-full flex-col px-4 py-4">
              <div className="flex items-center justify-between">
                <Brand brand={brand} />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface"
                  aria-label={a.closeMenu}
                >
                  <Icon name="close" />
                </button>
              </div>
              <nav aria-label={a.navLabel} className="mt-5 flex-1 overflow-y-auto">
                <NavList path={path} onNavigate={() => setOpen(false)} />
              </nav>
              <div className="border-t border-line pt-3">
                <ViewStore />
                {mode === "live" ? (
                  <Link
                    href="/admin/settings/security#password"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[15px] font-semibold text-ink/80 hover:bg-surface hover:text-ink"
                  >
                    Change password
                  </Link>
                ) : null}
                {mode === "live" ? (
                  <SignOutButton className="inline-flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold text-ink/80 hover:bg-surface hover:text-ink disabled:opacity-60" />
                ) : null}
              </div>
            </div>
          </dialog>

          <div className="min-w-0">
            {mode === "preview" ? (
              <div data-noprint role="note" className="flex items-start gap-2.5 bg-accent px-4 py-3 text-[15px] font-semibold text-ink sm:px-8">
                <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{a.previewBanner}</span>
              </div>
            ) : null}
            <div className="mx-auto max-w-[1180px] px-4 pb-16 pt-6 sm:px-8 sm:pt-8">{children}</div>
          </div>
        </div>
      </AdminToaster>
    </AdminModeProvider>
  );
}
