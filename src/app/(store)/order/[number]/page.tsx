import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDb, hasDatabase } from "@/db";
import { getCurrentSession } from "@/server/auth/session";
import { getMyOrder } from "@/server/orders/queries";
import { AppError } from "@/server/errors";
import { OrderTimeline, toTracking } from "@/components/order-timeline";
import { orderDate, orderMoney } from "@/components/order-money";
import { MergeOnce } from "@/components/merge-once";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

type Params = Promise<{ number: string }>;

/**
 * Order confirmation and detail (also where payment pages return to).
 * Only the customer who placed the order can see it.
 */
async function Order({ params }: { params: Params }) {
  const { number } = await params;
  const clean = decodeURIComponent(number).toUpperCase().slice(0, 40);
  if (!hasDatabase()) {
    return (
      <div className="mt-8 border border-line bg-surface p-6 sm:p-9">
        <p className="font-semibold">Orders aren&apos;t connected in this preview.</p>
        <Link href="/track?example=1" className="mt-3 inline-block font-semibold underline underline-offset-4">See how order tracking looks</Link>
      </div>
    );
  }
  const session = await getCurrentSession();
  if (!session) redirect(`/signin?next=${encodeURIComponent(`/order/${clean}`)}`);

  let o;
  try {
    o = await getMyOrder(getDb(), session.user.id, clean);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  const fresh = o.status === "placed";
  const m = (v: number) => orderMoney(v, o.currency);
  const a = o.shippingAddress as { name?: string; line1?: string; line2?: string | null; city: string; postcode?: string; country: string };

  return (
    <>
      <MergeOnce />
      <div className="mt-8 border border-line bg-surface p-6 sm:p-10">
        {fresh ? (
          <span className="grid h-14 w-14 place-items-center bg-ok-soft text-ok" aria-hidden>
            <svg viewBox="0 0 16 16" className="h-7 w-7"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        ) : null}
        <h1 className="mt-5 font-display text-[clamp(2rem,5vw,3rem)] font-semibold leading-none tracking-[-0.03em]">
          {fresh ? "Thanks, your order is in." : `Order ${o.number}`}
        </h1>
        <p className="mt-3 text-ink/70">
          {fresh ? <>Order <span className="font-semibold text-ink">{o.number}</span>, placed {orderDate(o.createdAt)}. We&apos;ll email {session.user.email} at every step.</> : <>Placed {orderDate(o.createdAt)}</>}
        </p>
        {o.paymentStatus === "pending" && o.paymentMethod !== "cod" && o.status !== "cancelled" ? (
          <p className="mt-4 bg-lilac/60 p-4 text-[15px]">We&apos;re waiting for the payment provider to confirm your payment. This usually takes a few seconds; refresh to check.</p>
        ) : null}
        {o.paymentStatus !== "paid" && o.paymentMethod === "cod" ? (
          <p className="mt-4 bg-accent-soft p-4 text-[15px]">Cash on delivery: please have {m(o.total)} ready for the courier.</p>
        ) : null}
        {o.paymentStatus !== "paid" && o.status !== "cancelled" && o.paymentMethodName ? (
          <div className="mt-4 bg-accent-soft p-4 text-[15px]">
            <p className="font-semibold">How to pay: {o.paymentMethodName}</p>
            {o.paymentInstructions ? <p className="mt-1 whitespace-pre-line">{o.paymentInstructions}</p> : null}
            <p className="mt-2 text-ink/70">Please use order number {o.number} as the reference. We&apos;ll confirm once your payment arrives.</p>
          </div>
        ) : null}
        <div className="mt-8">
          <OrderTimeline order={toTracking(o)} />
        </div>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-labelledby="items-h" className=" border border-line bg-surface p-6 sm:p-8">
          <h2 id="items-h" className="font-display text-xl font-bold">Items</h2>
          <ul className="mt-4 divide-y divide-line">
            {o.items.map((i) => (
              <li key={`${i.productId}-${i.variantLabel}`} className="flex justify-between gap-4 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{i.name}</span>
                  <span className="block text-sm text-ink/60">{i.variantLabel} × {i.qty}</span>
                </span>
                <span className="font-semibold">{m(i.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-[15px]">
            <div className="flex justify-between"><dt className="text-ink/70">Subtotal</dt><dd>{m(o.subtotal)}</dd></div>
            {o.discount > 0 ? <div className="flex justify-between text-ok"><dt>Discount{o.couponCode ? ` (${o.couponCode})` : ""}</dt><dd>−{m(o.discount)}</dd></div> : null}
            <div className="flex justify-between"><dt className="text-ink/70">Delivery</dt><dd>{o.shipping === 0 ? "Free" : m(o.shipping)}</dd></div>
            {o.tax > 0 ? <div className="flex justify-between"><dt className="text-ink/70">Tax{o.pricesIncludeTax ? " (included)" : ""}</dt><dd>{m(o.tax)}</dd></div> : null}
            <div className="flex justify-between pt-2 font-display text-xl font-bold"><dt>Total</dt><dd>{m(o.total)}</dd></div>
          </dl>
        </section>
        <section aria-labelledby="ship-h" className=" border border-line bg-surface p-6 sm:p-8">
          <h2 id="ship-h" className="font-display text-xl font-bold">Delivery</h2>
          <p className="mt-3 text-[15px] text-ink/75">
            {[a.name, a.line1, a.line2, a.city, a.postcode, a.country].filter(Boolean).join(", ")}
          </p>
          {o.shippingMethod ? <p className="mt-2 text-sm text-ink/60">{o.shippingMethod}</p> : null}
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/account" className="inline-flex h-11 items-center bg-ink px-5 font-semibold text-white hover:bg-brand">All orders</Link>
            <Link href="/shop" className="inline-flex h-11 items-center border-2 border-line px-5 font-semibold hover:border-ink">Keep shopping</Link>
          </div>
        </section>
      </div>
    </>
  );
}

export default function OrderPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-[980px] px-4 pt-8 sm:px-6 sm:pt-12">
      <Suspense fallback={<div className="mt-8 h-[300px] animate-pulse bg-line/60" />}>
        <Order params={params} />
      </Suspense>
    </div>
  );
}
