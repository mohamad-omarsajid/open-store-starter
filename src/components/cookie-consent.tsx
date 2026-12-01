"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const NAME = "store_consent";

function read(): string | null {
  const m = document.cookie.match(/(?:^|;\s*)store_consent=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Saves the choice for 180 days. The backend only sets optional cookies when it contains "analytics". */
export function setConsent(analytics: boolean) {
  const value = analytics ? "necessary,analytics" : "necessary";
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${NAME}=${encodeURIComponent(value)}; Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event("store:consent"));
}

/**
 * Small bottom bar asking about the one optional cookie (anonymous
 * abandoned-bag stats). Equal-weight Allow / Decline, no pre-ticked boxes.
 * Shown until the shopper chooses; changeable on the privacy page.
 */
export function CookieConsent() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a cookie after mount
    setShow(read() === null);
  }, []);

  if (!show) return null;
  const choose = (yes: boolean) => {
    setConsent(yes);
    setShow(false);
  };
  return (
    <div role="region" aria-label="Cookie choice" className="animate-fade-up fixed inset-x-3 bottom-3 z-[55] mx-auto max-w-[560px] border border-line bg-surface p-4 text-[13px] shadow-[0_12px_30px_-12px_rgba(0,0,0,.25)] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2">
      <p className="text-ink/80">
        With your OK we count visits and abandoned bags anonymously, so we can make the shop better. No ads, no tracking across sites.{" "}
        <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => choose(true)} className="r-ui h-10 flex-1 bg-ink px-4 text-[12px] font-semibold uppercase tracking-[0.1em] text-white">
          Allow
        </button>
        <button type="button" onClick={() => choose(false)} className="r-ui h-10 flex-1 border border-ink px-4 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink">
          Decline
        </button>
      </div>
    </div>
  );
}

/** On the privacy page: change the choice later. */
export function ConsentSwitch() {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => setV(read());
    sync();
    window.addEventListener("store:consent", sync);
    return () => window.removeEventListener("store:consent", sync);
  }, []);
  const on = Boolean(v?.includes("analytics"));
  return (
    <p className="mt-4 flex flex-wrap items-center gap-3">
      <span>Optional cookie is <strong>{v === null ? "not chosen yet" : on ? "allowed" : "declined"}</strong>.</span>
      <button type="button" onClick={() => setConsent(!on)} className="r-ui h-9 border border-ink px-4 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink hover:bg-ink hover:text-white">
        {on ? "Decline it" : "Allow it"}
      </button>
    </p>
  );
}
