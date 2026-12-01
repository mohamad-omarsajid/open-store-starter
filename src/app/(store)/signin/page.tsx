import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { hasDatabase } from "@/db";
import { getCurrentSession } from "@/server/auth/session";
import { safeNext } from "@/components/safe-next";
import { loadTaxonomy } from "@/components/site-data";
import { AuthForm } from "@/components/auth-form";
import { DevAdminLogin } from "@/components/account/dev-admin-login";
import { devAdminLoginEnabled } from "@/server/auth/dev-login";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

async function Form({ searchParams }: { searchParams: Promise<{ next?: string | string[]; reauth?: string | string[] }> }) {
  const sp = await searchParams;
  const next = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  const reauth = (Array.isArray(sp.reauth) ? sp.reauth[0] : sp.reauth) === "1";
  // Already signed in: go straight on. Not when the admin sent us here because its
  // sign-in expired: the old session still exists and that would bounce back and forth.
  if (!reauth && hasDatabase() && (await getCurrentSession())) redirect(safeNext(next));
  return (
    <>
      {reauth ? (
        <p role="status" className="mb-5 bg-accent-soft p-3.5 text-sm">
          Your admin sign-in has expired (they last 12 hours). Sign in again to continue.
        </p>
      ) : null}
      <AuthForm next={next} connected={hasDatabase()} googleEnabled={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)} />
      {devAdminLoginEnabled() ? <DevAdminLogin /> : null}
    </>
  );
}


export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const photo = (await loadTaxonomy()).departments.find((d) => d.photo)?.photo;
  return (
    <div className="mx-auto grid max-w-[1240px] grid-cols-[minmax(0,1fr)] gap-8 px-4 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12 lg:pt-12">
      {/* One editorial photo beside the form */}
      <section className="on-dark relative hidden min-h-[640px] overflow-hidden bg-[#ececea] text-white lg:block" aria-hidden>
        {photo ? <Image src={photo} alt="" fill sizes="50vw" className="object-cover" /> : null}
        <span className="shade-up absolute inset-0" />
        <div className="absolute inset-x-0 bottom-0 p-10">
          <p className="font-display text-5xl font-semibold leading-none tracking-[-0.03em]">Good to see you.</p>
          <p className="mt-3 max-w-sm text-white/85">Track orders, keep your addresses and pick up your cart on any device.</p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-md lg:self-center">
        <h1 className="font-display text-[clamp(2.4rem,6vw,3.5rem)] font-semibold leading-none tracking-[-0.03em]">Your account</h1>
        <p className="mb-7 mt-3 text-ink/70">Sign in or create an account in a few seconds.</p>
        <Suspense fallback={<div className="h-[430px] animate-pulse bg-line/60" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  );
}
