"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { SubmitFeedback, useAdminSubmit } from "./form-kit";
import { submitReviewReply, submitReviewStatus } from "./submit";
import { btn, input } from "./ui";
import { fmt } from "./format";
import { sized } from "@/lib/image-loader";

export type ReviewItem = {
  id: string;
  productName: string;
  productSlug: string;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  status: "pending" | "approved" | "hidden";
  adminReply: string | null;
  adminReplyAt: string | null;
  verified: boolean;
  photos: string[];
  createdAt: string;
};

const statusChip = {
  pending: { label: "Waiting for you", cls: "bg-accent-soft text-ink" },
  approved: { label: "Live on the store", cls: "bg-ok-soft text-ok" },
  hidden: { label: "Hidden", cls: "bg-line/70 text-ink/70" },
};

export function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`h-4 w-4 ${i <= n ? "text-accent" : "text-line"}`} aria-hidden>
          <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="currentColor" />
        </svg>
      ))}
    </span>
  );
}

export function ReviewCard({ r }: { r: ReviewItem }) {
  const status = useAdminSubmit(submitReviewStatus);
  const reply = useAdminSubmit(submitReviewReply);
  const [text, setText] = useState(r.adminReply ?? "");
  const [replying, setReplying] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = useId();
  const chip = statusChip[r.status];

  return (
    <article className={`rounded-[24px] bg-white p-5 sm:p-6 ${r.status === "pending" ? "ring-2 ring-accent/60" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/admin/products/${r.productId}`} className="rounded font-semibold text-brand underline-offset-4 hover:underline">
          {r.productName}
        </Link>
        <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${chip.cls}`}>{chip.label}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/65">
        <Stars n={r.rating} />
        <span className="font-semibold text-ink">{r.authorName}</span>
        {r.verified ? (
          <span className="rounded-full bg-brand-soft px-2 text-xs font-bold text-brand-deep">Verified buyer</span>
        ) : (
          <span className="text-xs">Not linked to an order</span>
        )}
        <span>{fmt.date(r.createdAt)}</span>
      </div>
      {/* The customer's words are shown as written: never editable here. */}
      <blockquote className="mt-3 border-l-4 border-line pl-4">
        {r.title ? <p className="font-semibold">{r.title}</p> : null}
        <p className="whitespace-pre-line text-[15px] text-ink/85">{r.body}</p>
      </blockquote>
      {r.photos.length ? <PhotoThumbs photos={r.photos} author={r.authorName} /> : null}

      {r.adminReply && !replying ? (
        <div className="mt-3 rounded-2xl bg-surface px-4 py-3 text-[15px]">
          <p className="text-sm font-semibold text-ink/65">Your reply{r.adminReplyAt ? ` · ${fmt.date(r.adminReplyAt)}` : ""}</p>
          <p className="whitespace-pre-line">{r.adminReply}</p>
        </div>
      ) : null}

      <SubmitFeedback s={status} />
      <div className="mt-4 flex flex-wrap gap-2">
        {r.status !== "approved" ? (
          <button type="button" disabled={status.pending} onClick={() => status.run({ id: r.id, status: "approved" })} className={btn.primary}>
            {r.status === "hidden" ? "Show on store" : "Approve"}
          </button>
        ) : null}
        {r.status !== "hidden" ? (
          <button type="button" disabled={status.pending} onClick={() => status.run({ id: r.id, status: "hidden" })} className={btn.secondary}>
            Hide
          </button>
        ) : null}
        <button type="button" aria-expanded={replying} onClick={() => setReplying(!replying)} className={btn.secondary}>
          {r.adminReply ? "Edit reply" : "Reply"}
        </button>
      </div>

      {replying ? (
        <form
          noValidate
          className="animate-fade mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return setErr("Write a reply, or use Remove reply.");
            setErr(null);
            reply.run({ id: r.id, reply: text.trim() });
          }}
        >
          <label htmlFor={id} className="mb-1 block text-sm font-semibold">
            Public reply as the store
          </label>
          <textarea
            id={id}
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={err ? true : undefined}
            aria-describedby={err ? `${id}-err` : `${id}-hint`}
            className={`${input} py-3`}
          />
          {err ? (
            <p id={`${id}-err`} className="mt-1 text-sm font-semibold text-alert-ink">
              {err}
            </p>
          ) : (
            <p id={`${id}-hint`} className="mt-1 text-sm text-ink/60">
              Shown under the review. {r.rating <= 2 ? "Thank them, say what you'll do, and offer a way to reach you." : ""}
            </p>
          )}
          <SubmitFeedback s={reply} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="submit" disabled={reply.pending} className={btn.primary}>
              Publish reply
            </button>
            {r.adminReply ? (
              <button type="button" disabled={reply.pending} onClick={() => reply.run({ id: r.id, reply: null })} className={btn.danger}>
                Remove reply
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </article>
  );
}

/** Customer photo thumbnails; click one to see it large (Esc or the backdrop closes it). */
function PhotoThumbs({ photos, author }: { photos: string[]; author: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) d.close();
  }, [open]);
  return (
    <>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Customer photos">
        {photos.map((p, i) => (
          <li key={p}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="block h-20 w-20 overflow-hidden rounded-xl bg-surface"
              aria-label={`Enlarge photo ${i + 1} from ${author}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- customer upload thumbnail */}
              <img src={sized(p, 256)} alt="" className="h-full w-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={ref}
        aria-label={`Photo from ${author}`}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        className="m-auto max-h-[90dvh] w-[min(720px,calc(100vw-32px))] overflow-hidden rounded-[20px] bg-white p-0 backdrop:bg-ink/60"
      >
        {open !== null ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- customer upload, full size */}
            <img src={sized(photos[open], 1600)} alt={`Photo ${open + 1} from ${author}`} className="max-h-[80dvh] w-full object-contain" />
            <button
              type="button"
              onClick={() => setOpen(null)}
              className="absolute right-3 top-3 rounded-full bg-white px-3 py-1.5 text-sm font-semibold shadow"
            >
              Close
            </button>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
