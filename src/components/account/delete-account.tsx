"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "../auth-client";

/**
 * Lets a customer delete their account (BRD privacy). Personal data is
 * removed on the server; order totals stay for the shop's accounts, without
 * the name. Needs typing DELETE to confirm.
 */
export function DeleteAccount() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setErr(null);
    try {
      const res = await authClient.deleteUser();
      if (res?.error) {
        setErr(res.error.message ?? "We couldn't delete your account. Please try again.");
        return;
      }
      try {
        localStorage.removeItem("store:v1");
      } catch {}
      window.dispatchEvent(new Event("store:auth"));
      router.replace("/");
      router.refresh();
    } catch {
      setErr("We couldn't reach the store. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="text-[13px] text-alert-ink underline underline-offset-4">
        Delete my account
      </button>
      <dialog ref={dialog} aria-labelledby="del-h" className="m-auto w-[min(92vw,440px)] border border-line bg-surface p-6 text-ink backdrop:bg-black/40">
        <h2 id="del-h" className="font-display text-xl font-semibold">Delete your account?</h2>
        <p className="mt-3 text-[14px] text-ink/75">
          Your name, email, addresses, wishlist and reviews are removed and you&apos;re signed out. Past orders stay in our accounts without your name. This can&apos;t be undone.
        </p>
        <label htmlFor="del-confirm" className="mt-4 block text-[12px] font-semibold uppercase tracking-[0.1em]">
          Type DELETE to confirm
        </label>
        <input id="del-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="r-ui mt-1.5 h-11 w-full border border-line bg-surface px-3 text-base outline-none focus:border-ink" />
        {err ? <p role="alert" className="mt-3 text-[13px] text-alert-ink">{err}</p> : null}
        <div className="mt-5 flex gap-2">
          <button type="button" disabled={typed !== "DELETE" || busy} onClick={confirm} className="r-ui h-11 flex-1 bg-alert-ink px-4 text-[12px] font-semibold uppercase tracking-[0.1em] text-white disabled:opacity-50">
            {busy ? "Deleting…" : "Delete account"}
          </button>
          <button type="button" onClick={() => dialog.current?.close()} className="r-ui h-11 flex-1 border border-ink px-4 text-[12px] font-semibold uppercase tracking-[0.1em]">
            Keep it
          </button>
        </div>
      </dialog>
    </>
  );
}
