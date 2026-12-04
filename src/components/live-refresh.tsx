"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY_MS = 3000;

/**
 * Keeps an open shop page up to date without a reload: every few seconds (only while the
 * tab is visible) it asks /api/live whether the admin changed anything, or, on an order
 * page, whether that order changed. If so the page re-renders in place (router.refresh),
 * keeping the bag, scroll position and anything typed.
 */
export function LiveRefresh() {
  const router = useRouter();
  const pathname = usePathname();
  const order = pathname.startsWith("/order/") ? decodeURIComponent(pathname.slice(7).split("/")[0] ?? "") : "";

  useEffect(() => {
    let last: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let busy = false;
    const url = `/api/live${order ? `?order=${encodeURIComponent(order)}` : ""}`;

    const check = async () => {
      clearTimeout(timer);
      if (stopped || busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) {
          const d = (await res.json()) as { v: number; o?: number | null };
          const now = `${d.v}:${d.o ?? ""}`;
          if (last !== null && now !== last) router.refresh();
          last = now;
        }
      } catch {
        /* offline: try again next time */
      } finally {
        busy = false;
      }
      if (!stopped) timer = setTimeout(check, EVERY_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };

    void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [order, router]);

  return null;
}
