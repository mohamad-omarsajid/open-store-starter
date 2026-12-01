"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

type Eligibility = { canReview: boolean; verifiedBuyer: boolean; alreadyReviewed: boolean; signedIn: boolean };

const field = "r-ui h-11 w-full border border-line bg-surface px-3 text-base outline-none focus:border-ink sm:text-[14px]";

/**
 * "Write a review" for verified buyers (BRD). Asks the server whether the
 * signed-in shopper bought this product; only then shows the form. Up to 3
 * photos, uploaded first to /api/uploads. Reviews may wait for approval.
 */
export function WriteReview({ productId, productName }: { productId: string; productName: string }) {
  const id = useId();
  const [state, setState] = useState<Eligibility | "off" | null>(null);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/reviews?productId=${encodeURIComponent(productId)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Eligibility) => setState(d))
      .catch((e) => {
        if (e?.name !== "AbortError") setState("off"); // no database: reviews can't be written here
      });
    return () => ctrl.abort();
  }, [productId]);

  if (state === null || state === "off") return null;

  if (!state.signedIn) {
    return (
      <p className="mt-5 border-t border-line pt-4 text-[13px]">
        Bought this?{" "}
        <Link href={`/signin?next=${encodeURIComponent(typeof window === "undefined" ? "/" : location.pathname + "#reviews")}`} className="font-semibold underline underline-offset-4">
          Sign in to write a review
        </Link>
        .
      </p>
    );
  }
  if (state.alreadyReviewed) return <p className="mt-5 border-t border-line pt-4 text-[13px] text-ink/60">Thanks, you&apos;ve already reviewed this.</p>;
  if (!state.canReview) return <p className="mt-5 border-t border-line pt-4 text-[13px] text-ink/60">Only customers who bought this item can review it.</p>;

  async function upload(file: File) {
    if (photos.length >= 3) return;
    const fd = new FormData();
    fd.append("file", file);
    setBusy(true);
    try {
      const r = await fetch("/api/uploads", { method: "POST", body: fd });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.url) setPhotos((p) => [...p, d.url]);
      else setMsg({ ok: false, text: d?.error?.message ?? (r.status === 413 ? "That photo is too big (max 3 MB)." : "That photo couldn't be uploaded.") });
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rating) return setMsg({ ok: false, text: "Choose a star rating." });
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId, rating, title: String(f.get("title") ?? "").trim(), body: String(f.get("body") ?? "").trim(), photos }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) return setMsg({ ok: false, text: d?.error?.message ?? "We couldn't send your review. Please try again." });
      setMsg({ ok: true, text: d?.review?.status === "pending" ? "Thanks! Your review will appear once it's approved." : "Thanks! Your review is live." });
      setState((s) => (s && s !== "off" ? { ...s, canReview: false, alreadyReviewed: true } : s));
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 border-t border-line pt-4">
      {msg?.ok ? <p role="status" className="text-[13px]">{msg.text}</p> : null}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="r-ui h-11 border border-ink px-5 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink hover:bg-ink hover:text-white">
          Write a review
        </button>
      ) : (
        <form onSubmit={submit} className="grid gap-3 text-ink" aria-label={`Review ${productName}`}>
          <fieldset>
            <legend className="text-[12px] font-semibold uppercase tracking-[0.1em]">Your rating</legend>
            <div className="mt-2 flex gap-1" role="radiogroup">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className="grid h-9 w-9 place-items-center">
                  <svg viewBox="0 0 20 20" className="h-6 w-6" aria-hidden>
                    <path d="M10 1.5l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.4 4.9 17.2 6 11.5 1.7 7.5l5.8-.7z" fill={n <= rating ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.2" />
                  </svg>
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-t`} className="text-[12px] font-semibold uppercase tracking-[0.1em]">Title</label>
            <input id={`${id}-t`} name="title" required maxLength={120} className={field} />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-b`} className="text-[12px] font-semibold uppercase tracking-[0.1em]">Your review</label>
            <textarea id={`${id}-b`} name="body" required minLength={10} maxLength={2000} rows={4} className={`${field} h-auto py-2.5`} />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-p`} className="text-[12px] font-semibold uppercase tracking-[0.1em]">
              Photos <span className="font-normal normal-case tracking-normal text-ink/55">(optional, up to 3)</span>
            </label>
            <input
              id={`${id}-p`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy || photos.length >= 3}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = "";
              }}
              className="text-[13px]"
            />
            {photos.length ? (
              <ul className="flex gap-2">
                {photos.map((src) => (
                  <li key={src} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- just-uploaded customer photo preview */}
                    <img src={src} alt="" className="r-card h-16 w-16 object-cover" />
                    <button type="button" onClick={() => setPhotos((p) => p.filter((x) => x !== src))} className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-ink text-[11px] text-white" aria-label="Remove photo">
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {msg && !msg.ok ? <p role="alert" className="text-[13px] text-alert-ink">{msg.text}</p> : null}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="r-ui h-11 bg-ink px-6 text-[12px] font-semibold uppercase tracking-[0.12em] text-white disabled:opacity-60">
              {busy ? "Sending…" : "Send review"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-11 px-4 text-[12px] font-semibold uppercase tracking-[0.12em] underline underline-offset-4">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
