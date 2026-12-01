import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrderTimeline, type OrderTrackingView } from "@/components/order-timeline";
import { TrackLookup } from "@/components/track-lookup";

export const metadata: Metadata = {
  title: "Track an order",
  description: "Check where your order is with your order number and email.",
};

type SP = Promise<{ example?: string }>;

/** Clearly labelled sample, so the page can be previewed before the database is connected. */
function example(): OrderTrackingView {
  const d = (days: number, h: number) => new Date(Date.UTC(2026, 10, 30 - days, h, 12)).toISOString();
  return {
    number: "KSK-10421",
    status: "shipped",
    placedAt: d(2, 9),
    events: [
      { status: "placed", at: d(2, 9) },
      { status: "confirmed", at: d(2, 9) },
      { status: "packed", at: d(2, 13) },
      { status: "shipped", at: d(1, 10) },
    ],
    courier: "Royal Mail Tracked 24",
    trackingNumber: "RM 4821 9930 5GB",
  };
}

async function Example({ searchParams }: { searchParams: SP }) {
  if ((await searchParams).example !== "1") return null;
  const o = example();
  return (
    <div className="mt-8 border border-line bg-surface p-6 sm:p-10">
      <p className="mb-6 inline-block bg-lilac px-3 py-1 text-sm font-semibold">Example order, not a real one</p>
      <h2 className="mb-8 font-display text-3xl font-semibold tracking-[-0.03em]">Order {o.number}</h2>
      <OrderTimeline order={o} />
    </div>
  );
}

export default function TrackPage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="mx-auto max-w-[920px] px-4 pt-8 sm:px-6 sm:pt-12">
      <h1 className="font-display text-[clamp(2.4rem,7vw,4.5rem)] font-semibold leading-[0.95] tracking-[-0.03em]">Where&apos;s my order?</h1>
      <p className="mt-3 max-w-xl text-ink/70">
        Enter your order number (it&apos;s in your confirmation email) and the email you ordered with. No account needed.
      </p>
      <TrackLookup />
      <p className="mt-3 text-sm text-ink/60">
        Signed in? Your orders are all in <Link href="/account" className="font-semibold underline underline-offset-4">your account</Link>.{" "}
        <Link href="/track?example=1" className="font-semibold underline underline-offset-4">See an example</Link>
      </p>
      <Suspense fallback={null}>
        <Example searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
