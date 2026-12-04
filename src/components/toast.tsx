"use client";

import Link from "next/link";
import { useStoreActions, useToast } from "./store-provider";

export function Toaster() {
  const { dismissToast } = useStoreActions();
  const toast = useToast();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">
      {toast ? (
        <div
          key={toast.id}
          className="animate-fade-up on-dark pointer-events-auto flex w-full max-w-md items-center gap-3 bg-ink py-3 pl-4 pr-2 text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,.4)]"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center text-white">
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{toast.title}</p>
            {toast.body ? <p className="truncate text-sm text-white/70">{toast.body}</p> : null}
          </div>
          {toast.href ? (
            <Link
              href={toast.href}
              onClick={dismissToast}
              className="border-b border-white pb-0.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-white hover:opacity-70"
            >
              {toast.action}
            </Link>
          ) : null}
          <button type="button" onClick={dismissToast} className="grid h-9 w-9 place-items-center text-white/70 hover:text-white" aria-label="Dismiss">
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}
