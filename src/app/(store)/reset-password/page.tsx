import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/account/reset-password-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

type SP = Promise<{ token?: string; error?: string }>;

async function Form({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  if (sp.error || !sp.token) {
    return (
      <p className="mt-6 border border-line p-5 text-[15px]">
        This reset link has expired or was already used. Go back to sign in and press “Forgot password?” to get a new one.
      </p>
    );
  }
  return <ResetPasswordForm token={sp.token} />;
}

/** Where the "reset your password" email link lands. */
export default function ResetPasswordPage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="mx-auto max-w-md px-4 pt-12 sm:px-6">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)] font-semibold tracking-[-0.02em]">Choose a new password</h1>
      <Suspense fallback={<div className="mt-6 h-40 animate-pulse bg-line/60" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
