"use client";

import { useEffect } from "react";

/**
 * After a sign-in that left the page (Google), merge this device's guest cart
 * and wishlist into the account once per browser session.
 */
export function MergeOnce() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("store:merged")) return;
      sessionStorage.setItem("store:merged", "1");
      const saved = JSON.parse(localStorage.getItem("store:v1") ?? "{}") as { cart?: { variantId: string; qty: number }[]; wishlist?: string[] };
      void fetch("/api/merge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cart: (saved.cart ?? []).map(({ variantId, qty }) => ({ variantId, qty })), wishlist: saved.wishlist ?? [] }),
      }).catch(() => {});
    } catch {}
  }, []);
  return null;
}
