"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { authClient } from "../auth-client";

export function ResetPasswordForm({ token }: { token: string }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pw = String(f.get("password") ?? "");
    if (pw !== String(f.get("confirm") ?? "")) return setMsg({ ok: false, text: "The two passwords don't match." });
    setBusy(true);
    setMsg(null);
    try {
      const res = await authClient.resetPassword({ newPassword: pw, token });
      if (res?.error) setMsg({ ok: false, text: res.error.message ?? "This link has expired. Ask for a new one from the sign-in page." });
      else setMsg({ ok: true, text: "Your password is changed. You can sign in with it now." });
    } catch {
      setMsg({ ok: false, text: "We couldn't reach the store. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  if (msg?.ok) {
    return (
      <div className="mt-6">
        <p role="status" className="text-[15px]">{msg.text}</p>
        <Link href="/signin" className="r-ui mt-5 inline-flex h-12 items-center bg-ink px-7 text-[12px] font-semibold uppercase tracking-[0.12em] text-white">
          Sign in
        </Link>
      </div>
    );
  }

  const input = "r-ui h-12 w-full border border-line bg-surface px-3 text-base outline-none focus:border-ink";
  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4">
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-pw`} className="text-sm font-semibold">New password</label>
        <input id={`${id}-pw`} name="password" type="password" required minLength={10} autoComplete="new-password" className={input} aria-describedby={`${id}-hint`} />
        <p id={`${id}-hint`} className="text-sm text-ink/60">At least 10 characters.</p>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-c`} className="text-sm font-semibold">Type it again</label>
        <input id={`${id}-c`} name="confirm" type="password" required minLength={10} autoComplete="new-password" className={input} />
      </div>
      {msg ? <p role="alert" className="text-[14px] text-alert-ink">{msg.text}</p> : null}
      <button type="submit" disabled={busy} className="r-ui h-12 bg-ink text-[12px] font-semibold uppercase tracking-[0.12em] text-white disabled:opacity-60">
        {busy ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
