import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { hasDatabase } from "@/db";
import { getCurrentSession } from "@/server/auth/session";
import { t } from "@/config/strings";
import { AuthForm } from "@/components/auth-form";
import { CheckoutFlow } from "@/components/checkout/checkout-flow";
import { MergeOnce } from "@/components/merge-once";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

type SP = Promise<{ preview?: string; cancelled?: string }>;

/**
 * Guests sign in here (BRD: only when they press Checkout) and then continue
 * on this same page. Without a database the steps can still be previewed.
 */
async function Gate({ searchParams }: { searchParams: SP }) {
  const connected = hasDatabase();
  const session = connected ? await getCurrentSession() : null;
  const sp = await searchParams;
  if (session)
    return (
      <>
        <MergeOnce />
        <CheckoutFlow preview={false} email={session.user.email} cancelled={sp.cancelled?.toUpperCase().slice(0, 40)} />
      </>
    );

  if (!connected && sp.preview === "1") return <CheckoutFlow preview />;

  return (
    <div className="mx-auto mt-4 grid max-w-[980px] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <div className=" border border-line bg-surface p-6 sm:p-9">
        <h1 className="font-display text-[clamp(2rem,5vw,2.75rem)] font-semibold leading-none tracking-[-0.03em]">{t.checkout.title}</h1>
        <p className="mb-6 mt-3 text-ink/70">{t.checkout.body}</p>
        <AuthForm next="/checkout" connected={connected} compact googleEnabled={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)} />
      </div>
      <div className="grid gap-4">
        <ol className="grid gap-2 bg-brand-deep p-6 text-white sm:p-8" aria-label="What happens next">
          <li className="font-display text-xl font-bold">After you sign in</li>
          {t.checkout.steps.map((s, i) => (
            <li key={s} className="flex items-center gap-3 text-white/85">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-sm font-bold text-accent">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        {!connected ? (
          <Link href="/checkout?preview=1" className="grid h-14 place-items-center border-2 border-ink font-bold transition-colors hover:bg-ink hover:text-white">
            Preview the checkout steps
          </Link>
        ) : null}
        <Link href="/cart" className="justify-self-start font-semibold underline underline-offset-4">
          Back to cart
        </Link>
      </div>
    </div>
  );
}

export default function CheckoutPage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-8 sm:px-6">
      <Suspense fallback={<div className="mx-auto mt-4 h-[520px] max-w-[980px] animate-pulse bg-line/60" />}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
