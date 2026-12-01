import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDb, hasDatabase } from "@/db";
import { listMyOrders } from "@/server/orders/queries";
import { listAddresses } from "@/server/customers/addresses";
import { MergeOnce } from "@/components/merge-once";
import { orderDate, orderMoney } from "@/components/order-money";
import { getCurrentSession, publicUser } from "@/server/auth/session";
import { SignOutButton } from "@/components/account/sign-out-button";
import { DeleteAccount } from "@/components/account/delete-account";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

function NotConnected() {
  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="border border-line bg-surface p-6 sm:p-9">
        <h2 className="font-display text-2xl font-semibold">Accounts aren&apos;t connected yet</h2>
        <p className="mt-2 max-w-prose text-ink/70">
          This preview has no customer database, so there&apos;s nothing to sign in to. Your cart and wishlist still work on this device.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/wishlist" className="inline-flex h-12 items-center bg-ink px-6 font-semibold text-white hover:bg-brand">Your wishlist</Link>
          <Link href="/track?example=1" className="inline-flex h-12 items-center border-2 border-line px-6 font-semibold hover:border-ink">See how tracking looks</Link>
        </div>
      </div>
      <AccountPromise />
    </div>
  );
}

function AccountPromise() {
  return (
    <ul className="on-dark grid content-start gap-3 bg-brand-deep p-6 text-white sm:p-9">
      <li className="font-display text-xl font-semibold">With an account you can</li>
      {["Follow every order from placed to delivered", "Check out faster with saved addresses", "Review things you've bought", "Pick up your cart on any device"].map((x) => (
        <li key={x} className="flex gap-3 text-white/85">
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
          {x}
        </li>
      ))}
    </ul>
  );
}

async function Account() {
  if (!hasDatabase()) return <NotConnected />;
  const session = await getCurrentSession();
  if (!session) redirect("/signin?next=/account");
  const me = publicUser(session)!;

  const [orders, addresses] = await Promise.all([listMyOrders(getDb(), me.id), listAddresses(getDb(), me.id)]);

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <section aria-labelledby="orders-h" className="border border-line bg-surface p-6 sm:p-8">
        <h2 id="orders-h" className="font-display text-2xl font-semibold">Your orders</h2>
        {orders.length === 0 ? (
          <div className="mt-4 bg-surface p-6">
            <p className="font-semibold">No orders yet</p>
            <p className="mt-1 text-ink/70">When you place one, you can follow it here step by step.</p>
            <Link href="/shop" className="mt-4 inline-flex h-11 items-center bg-brand px-5 font-semibold text-white hover:bg-brand-deep">Start shopping</Link>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {orders.map((o) => (
              <li key={o.number}>
                <Link href={`/order/${o.number}`} className="flex items-center gap-4 py-4 hover:bg-surface/60 sm: sm:px-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{o.number}</span>
                    <span className="block text-sm text-ink/60">{orderDate(o.createdAt)}</span>
                  </span>
                  <span className={` px-3 py-1 text-sm font-semibold ${o.status === "cancelled" || o.status === "refunded" ? "bg-alert/15 text-alert-ink" : o.status === "delivered" ? "bg-ok-soft text-ok" : "bg-brand-soft text-brand-deep"}`}>
                    {o.statusLabel}
                  </span>
                  <span className="w-24 text-right font-semibold">{orderMoney(o.total, o.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <MergeOnce />

      <aside className="grid gap-4">
        <section aria-labelledby="me-h" className="border border-line bg-surface p-6">
          <h2 id="me-h" className="font-display text-xl font-semibold">Details</h2>
          <p className="mt-3 font-semibold">{me.name}</p>
          <p className="text-ink/70">{me.email}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <SignOutButton />
            {me.isAdmin ? (
              <Link href="/admin" className="inline-flex h-11 items-center bg-ink px-5 font-semibold text-white hover:bg-brand">Store admin</Link>
            ) : null}
          </div>
          {!me.isAdmin ? (
            <div className="mt-6 border-t border-line pt-4">
              <DeleteAccount />
            </div>
          ) : null}
        </section>
        <section aria-labelledby="addr-h" className="border border-line bg-surface p-6">
          <h2 id="addr-h" className="font-display text-xl font-semibold">Addresses</h2>
          {addresses.length === 0 ? (
            <p className="mt-2 text-ink/70">Addresses you use at checkout are saved here.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {addresses.map((a) => (
                <li key={a.id} className="border border-line bg-surface p-4 text-[15px]">
                  <p className="font-semibold">{a.name}{a.isDefault ? <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs">Default</span> : null}</p>
                  <p className="text-ink/70">{[a.line1, a.line2, a.city, a.postcode, a.country].filter(Boolean).join(", ")}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-8 sm:px-6">
      <h1 className="font-display text-[clamp(2.4rem,6vw,4rem)] font-semibold leading-none tracking-[-0.03em]">Your account</h1>
      <Suspense fallback={<div className="mt-8 h-[360px] animate-pulse bg-line/60" />}>
        <Account />
      </Suspense>
    </div>
  );
}
