"use client";

import Link from "next/link";
import { SignOutButton } from "../account/sign-out-button";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { adminEnableTotp, adminStartTotpSetup, adminVerifyTotp } from "@/server/admin/actions";
import { Notice } from "./form-kit";
import { btn, input } from "./ui";

/**
 * Shown by the admin layout instead of the panel when the admin has signed in
 * but still has to pass (or set up) the authenticator-app check.
 */
export function TwoFactorScreen({ code, message }: { code: "2fa_required" | "2fa_setup_required"; message: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-4 py-10">
      <div className="w-full max-w-md rounded-[24px] bg-white p-6 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-ink/55">Admin</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.04em]">
          {code === "2fa_setup_required" ? "Set up your authenticator" : "Enter your code"}
        </h1>
        <p className="mt-2 text-ink/70">{message}</p>
        {code === "2fa_setup_required" ? <Setup /> : <Verify />}
        <div className="mt-6 flex items-center gap-4 text-sm font-semibold text-ink/65">
          <Link href="/" className="rounded underline underline-offset-4">
            Back to the store
          </Link>
          <SignOutButton className="rounded underline underline-offset-4 disabled:opacity-60" />
        </div>
      </div>
    </div>
  );
}

function CodeField({ value, onChange, error, label = "6-digit code" }: { value: string; onChange: (v: string) => void; error: string | null; label?: string }) {
  const id = useId();
  return (
    <div className="mt-5">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={24}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className={`${input} font-mono tracking-[0.3em]`}
      />
      {error ? (
        <p id={`${id}-err`} className="mt-1 text-sm font-semibold text-alert-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Verify() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!code.trim()) return setErr("Enter the code from your authenticator app, or a backup code.");
        setBusy(true);
        const r = await adminVerifyTotp(code);
        setBusy(false);
        if (!r.ok) return setErr(r.message);
        router.refresh();
      }}
    >
      <CodeField value={code} onChange={setCode} error={err} label="Code from your authenticator app (or a backup code)" />
      <button type="submit" disabled={busy} className={`${btn.primary} mt-4 w-full`}>
        {busy ? "Checking…" : "Continue"}
      </button>
    </form>
  );
}

export function Setup() {
  const router = useRouter();
  const [secret, setSecret] = useState<{ secret: string; uri: string } | null>(null);
  const [backup, setBackup] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (backup)
    return (
      <div className="mt-5">
        <Notice tone="ok">Two-factor is on.</Notice>
        <p className="mt-4 font-semibold">Your backup codes</p>
        <p className="text-sm text-ink/70">Each works once if you lose your phone. Save them somewhere safe now: they won&apos;t be shown again.</p>
        <ul className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-surface p-4 font-mono text-[15px]">
          {backup.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <button type="button" onClick={() => router.refresh()} className={`${btn.primary} mt-4 w-full`}>
          I&apos;ve saved them, open the admin
        </button>
      </div>
    );

  if (!secret)
    return (
      <div className="mt-5">
        <p className="text-[15px] text-ink/75">You&apos;ll need an authenticator app (Google Authenticator, 1Password, Authy…) on your phone.</p>
        {err ? <Notice tone="error">{err}</Notice> : null}
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await adminStartTotpSetup();
            setBusy(false);
            if (!r.ok) return setErr(r.message);
            setSecret(r.data);
          }}
          className={`${btn.primary} mt-4 w-full`}
        >
          {busy ? "Starting…" : "Start setup"}
        </button>
      </div>
    );

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const c = code.replace(/\s/g, "");
        if (!/^\d{6}$/.test(c)) return setErr("Enter the 6 digits your app shows.");
        setBusy(true);
        const r = await adminEnableTotp(c);
        setBusy(false);
        if (!r.ok) return setErr(r.message);
        setBackup(r.data.backupCodes);
      }}
    >
      <ol className="mt-5 list-decimal space-y-2 pl-5 text-[15px] text-ink/80">
        <li>
          In your app, add an account and choose <strong>enter a setup key</strong> (or open the link below on your phone).
        </li>
        <li>
          Setup key: <code className="break-all rounded bg-surface px-1.5 py-0.5 font-mono">{secret.secret}</code>
        </li>
        <li>Type the 6-digit code it shows.</li>
      </ol>
      <a href={secret.uri} className="mt-2 inline-block rounded text-sm font-semibold text-brand underline underline-offset-4">
        Open in authenticator app
      </a>
      <CodeField value={code} onChange={setCode} error={err} />
      <button type="submit" disabled={busy} className={`${btn.primary} mt-4 w-full`}>
        {busy ? "Checking…" : "Turn on two-factor"}
      </button>
    </form>
  );
}
