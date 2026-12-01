"use client";

import { useState } from "react";

/**
 * "Sign in as admin (local development only)". Only rendered when the server
 * says it's allowed (not production, ALLOW_DEV_ADMIN_LOGIN=1, local database).
 * Creates a real admin session on the server; shows the authenticator key once
 * if one was just created.
 */
export function DevAdminLogin() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [totp, setTotp] = useState<{ secret: string; redirect: string } | null>(null);

  async function go() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/dev/admin-login", { method: "POST" });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d?.ok) {
        setErr(d?.error?.message ?? "Local admin sign-in isn't available. Check ALLOW_DEV_ADMIN_LOGIN in .env.local and restart the dev server.");
        return;
      }
      window.dispatchEvent(new Event("store:auth"));
      if (d.totp?.secret) setTotp({ secret: d.totp.secret, redirect: d.redirect || "/admin" });
      else location.href = d.redirect || "/admin";
    } catch {
      setErr("Couldn't reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 border border-dashed border-ink/30 p-4">
      <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink/60">Local development only</p>
      {totp ? (
        <div className="mt-2 text-[14px]">
          <p>You&apos;re signed in as the admin. An authenticator key was created for this local admin. Add it to an authenticator app if you want to use codes, or skip this:</p>
          <p className="mt-2 break-all bg-panel p-2 font-mono text-[13px]">{totp.secret}</p>
          <a href={totp.redirect} className="r-ui mt-3 inline-flex h-11 items-center bg-ink px-5 text-[12px] font-semibold uppercase tracking-[0.1em] text-white">
            Go to admin
          </a>
        </div>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-ink/65">Google sign-in isn&apos;t set up on this computer. Use this to open the admin with the temporary database.</p>
          <button type="button" onClick={go} disabled={busy} className="r-ui mt-3 h-11 border border-ink px-5 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink hover:bg-ink hover:text-white disabled:opacity-60">
            {busy ? "Signing in…" : "Sign in as admin"}
          </button>
          {err ? <p role="alert" className="mt-2 text-[13px] text-alert-ink">{err}</p> : null}
        </>
      )}
    </div>
  );
}
