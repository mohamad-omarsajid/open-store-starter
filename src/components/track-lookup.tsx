"use client";

import { useState } from "react";
import { OrderTimeline, toTracking, type OrderTrackingView } from "./order-timeline";

const field =
  "h-13 w-full border-2 border-line bg-surface px-4 text-base outline-none transition-colors placeholder:text-ink/40 focus:border-brand";

/** Order number + email lookup against /api/track (rate limited on the server). */
export function TrackLookup() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ title: string; body: string } | null>(null);
  const [order, setOrder] = useState<OrderTrackingView | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const number = String(f.get("number") ?? "").trim().toUpperCase();
    const email = String(f.get("email") ?? "").trim();
    setBusy(true);
    setMsg(null);
    setOrder(null);
    try {
      const res = await fetch("/api/track", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ number, email }) });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.order) setOrder(toTracking(data.order));
      else if (data?.error?.code === "not_configured")
        setMsg({ title: "Order lookup isn't connected yet", body: "This preview has no order database. Once the store is connected, this page shows the live status." });
      else if (res.status === 429) setMsg({ title: "Too many tries", body: "Wait a few minutes, then try again." });
      else if (res.status === 404)
        setMsg({ title: "We couldn't find that order", body: "Check the order number and use the same email you ordered with." });
      else setMsg({ title: "Something went wrong", body: data?.error?.message ?? "Please try again." });
    } catch {
      setMsg({ title: "We couldn't reach the store", body: "Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form method="post" onSubmit={onSubmit} className="mt-7 grid gap-3 border border-line bg-surface p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6">
        <div className="grid gap-1.5">
          <label htmlFor="track-number" className="text-sm font-semibold">Order number</label>
          <input id="track-number" name="number" required minLength={4} placeholder="KSK-10421" autoComplete="off" className={`${field} uppercase`} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="track-email" className="text-sm font-semibold">Email used for the order</label>
          <input id="track-email" name="email" type="email" required autoComplete="email" inputMode="email" placeholder="you@example.com" className={field} />
        </div>
        <button type="submit" disabled={busy} className="h-13 bg-ink px-7 font-bold text-white transition-colors hover:bg-brand disabled:opacity-60">
          {busy ? "Looking…" : "Track order"}
        </button>
      </form>

      <div aria-live="polite">
        {msg ? (
          <div className="mt-8 bg-accent-soft p-6">
            <p className="font-semibold">{msg.title}</p>
            <p className="mt-1 text-ink/75">{msg.body}</p>
          </div>
        ) : null}
        {order ? (
          <div className="mt-8 border border-line bg-surface p-6 sm:p-10">
            <h2 className="mb-8 font-display text-3xl font-semibold tracking-[-0.03em]">Order {order.number}</h2>
            <OrderTimeline order={order} />
          </div>
        ) : null}
      </div>
    </>
  );
}
