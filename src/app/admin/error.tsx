"use client";

/** A backend loader failed (shown inside the admin shell). */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="rounded-[24px] bg-white px-6 py-10 text-center">
      <h1 className="font-display text-2xl font-bold tracking-[-0.03em]">This screen couldn&apos;t load</h1>
      <p className="mx-auto mt-2 max-w-md text-ink/70">{error.message || "Something went wrong on the server."} Nothing was changed.</p>
      <button type="button" onClick={reset} className="mt-5 inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-semibold text-white hover:bg-brand">
        Try again
      </button>
    </div>
  );
}
