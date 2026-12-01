import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadReviews } from "@/components/admin/data";
import { PageHeader, Skeleton, btn } from "@/components/admin/ui";
import { ReviewCard } from "@/components/admin/review-card";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = { title: "Reviews" };

const statuses = [
  [undefined, "All"],
  ["pending", "Waiting"],
  ["approved", "Live"],
  ["hidden", "Hidden"],
] as const;

export default function ReviewsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Reviews searchParams={searchParams} />
    </Suspense>
  );
}

async function Reviews({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAdmin("/admin/reviews");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const status = ["pending", "approved", "hidden"].includes(String(sp.status)) ? String(sp.status) : undefined;
  const ratingN = Number(sp.rating);
  const rating = Number.isInteger(ratingN) && ratingN >= 1 && ratingN <= 5 ? ratingN : undefined;
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const { reviews, hasMore } = await loadReviews(ctx, { status, rating, page });
  const href = (p: { status?: string; rating?: number; page?: number }) => {
    const q = new URLSearchParams();
    if (p.status) q.set("status", p.status);
    if (p.rating) q.set("rating", String(p.rating));
    if (p.page && p.page > 1) q.set("page", String(p.page));
    const s = q.toString();
    return `/admin/reviews${s ? `?${s}` : ""}`;
  };
  const chip = (on: boolean) =>
    `inline-flex h-10 shrink-0 items-center rounded-full border-2 px-4 text-[15px] font-semibold ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/40"}`;
  const waiting = reviews.filter((r) => r.status === "pending").length;

  return (
    <>
      <PageHeader
        title="Reviews"
        crumbs={[{ label: "Marketing" }]}
        lead="Approve, hide or reply. Customers' words are shown exactly as written and can't be edited."
      />
      <nav aria-label="Filter by status" className="rail -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {statuses.map(([v, l]) => (
          <Link key={l} href={href({ status: v, rating })} aria-current={status === v ? "true" : undefined} className={chip(status === v)}>
            {l}
          </Link>
        ))}
      </nav>
      <nav aria-label="Filter by rating" className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-ink/60">Rating:</span>
        {[undefined, 5, 4, 3, 2, 1].map((n) => (
          <Link
            key={n ?? "any"}
            href={href({ status, rating: n })}
            aria-current={rating === n ? "true" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full px-3 font-semibold ${rating === n ? "bg-ink text-white" : "bg-white text-ink/75 hover:text-ink"}`}
          >
            {n ? `${n}★` : "Any"}
          </Link>
        ))}
      </nav>
      <p className="mb-3 mt-5 text-sm text-ink/65" aria-live="polite">
        {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
        {page > 1 ? ` on page ${page}` : ""}
        {waiting && status !== "pending" ? ` · ${waiting} waiting for you` : ""}
      </p>
      {reviews.length ? (
        <div className="space-y-4">
          {reviews.map((r) => (
            <ReviewCard key={r.id} r={r} />
          ))}
        </div>
      ) : (
        <div className="rounded-[24px] bg-white px-6 py-10 text-center">
          <p className="font-display text-xl font-bold">{status === "pending" ? "Nothing waiting" : "No reviews match"}</p>
          <p className="mt-1 text-ink/70">{status === "pending" ? "Every review has been dealt with." : "Try another filter."}</p>
        </div>
      )}
      {page > 1 || hasMore ? (
        <nav aria-label="Pages" className="mt-6 flex gap-2">
          {page > 1 ? (
            <Link href={href({ status, rating, page: page - 1 })} className={btn.secondary}>
              Newer
            </Link>
          ) : null}
          {hasMore ? (
            <Link href={href({ status, rating, page: page + 1 })} className={btn.secondary}>
              Older
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
