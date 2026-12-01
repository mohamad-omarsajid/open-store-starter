import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Order placed", robots: { index: false } };

type SP = Promise<{ order?: string | string[] }>;

/** Where payment pages (and cash on delivery) send the buyer back: forward to the order page. */
async function Forward({ searchParams }: { searchParams: SP }) {
  const raw = (await searchParams).order;
  const number = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase().slice(0, 40);
  redirect(number ? `/order/${encodeURIComponent(number)}` : "/account");
  return null;
}

export default function CheckoutComplete({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-[820px] px-4 pt-12 text-ink/70">Opening your order…</p>}>
      <Forward searchParams={searchParams} />
    </Suspense>
  );
}
