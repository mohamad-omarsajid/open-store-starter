"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { adminChangePassword } from "@/server/admin/actions";
import { SignOutButton } from "../account/sign-out-button";
import { Notice } from "./form-kit";
import { btn, input } from "./ui";

const MIN = 8;

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  hint,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hint?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="mt-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          className={`${input} pr-16`}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute inset-y-0 right-2 my-auto h-9 rounded-full px-3 text-sm font-semibold text-ink/65 hover:bg-surface"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>
      {hint ? <p className="mt-1.5 text-sm text-ink/60">{hint}</p> : null}
    </div>
  );
}

function Card({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-4 py-10">
      <div className="w-full max-w-md rounded-[24px] bg-white p-6 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-ink/55">Admin</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.04em]">{title}</h1>
        <p className="mt-2 text-ink/70">{lead}</p>
        {children}
      </div>
    </div>
  );
}

/** The admin sign-in: one password. Shown by the admin layout when no admin is signed in. */
export function AdminLoginScreen({ localDefault }: { localDefault: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Sign in" lead="Enter the admin password. This browser stays signed in until you sign out.">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!password) return setErr("Enter the password.");
          setBusy(true);
          setErr(null);
          try {
            const res = await fetch("/api/admin-login", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ password }),
            });
            const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
            if (!res.ok) {
              setErr(res.status === 429 ? "Too many tries. Wait a minute and try again." : (body?.error?.message ?? "Couldn't sign in. Try again."));
              return;
            }
            router.refresh();
          } catch {
            setErr("Couldn't reach the store. Check your connection and try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          autoFocus
          hint={localDefault ? "First time on this computer? The starting password is admin. You'll choose your own next." : undefined}
        />
        {err ? <Notice tone="error">{err}</Notice> : null}
        <button type="submit" disabled={busy} className={`${btn.primary} mt-5 w-full`}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <Link href="/" className="mt-6 inline-block rounded text-sm font-semibold text-ink/65 underline underline-offset-4">
        Back to the store
      </Link>
    </Card>
  );
}

/** Current + new + repeat. Used for the first-sign-in change and in Settings. */
export function ChangePasswordForm({ first = false, onDone }: { first?: boolean; onDone?: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setOk(false);
        if (next.length < MIN) return setErr(`Use at least ${MIN} characters.`);
        if (next !== again) return setErr("The two new passwords don't match.");
        setBusy(true);
        setErr(null);
        const r = await adminChangePassword(current, next);
        setBusy(false);
        if (!r.ok) return setErr(r.message);
        setCurrent("");
        setNext("");
        setAgain("");
        setOk(true);
        onDone?.();
      }}
    >
      <PasswordField
        label={first ? "Starting password" : "Current password"}
        value={current}
        onChange={setCurrent}
        autoComplete="current-password"
        autoFocus={first}
        hint={first ? "The one you just signed in with." : undefined}
      />
      <PasswordField
        label="New password"
        value={next}
        onChange={setNext}
        autoComplete="new-password"
        hint={`At least ${MIN} characters. A short sentence is easy to remember.`}
      />
      <PasswordField label="Type the new password again" value={again} onChange={setAgain} autoComplete="new-password" />
      {err ? <Notice tone="error">{err}</Notice> : null}
      {ok && !first ? <Notice tone="ok">Password changed. Any other browser signed in to the admin has been signed out.</Notice> : null}
      <button type="submit" disabled={busy} className={`${btn.primary} mt-5 ${first ? "w-full" : ""}`}>
        {busy ? "Saving…" : first ? "Save and open the admin" : "Change password"}
      </button>
    </form>
  );
}

/** After the first sign-in with the starting password: nothing else opens until it's replaced. */
export function FirstPasswordScreen() {
  const router = useRouter();
  return (
    <Card title="Choose your password" lead="You signed in with the starting password. Pick your own now; you'll use it from now on.">
      <ChangePasswordForm first onDone={() => router.refresh()} />
      <div className="mt-6 text-sm font-semibold text-ink/65">
        <SignOutButton className="rounded underline underline-offset-4 disabled:opacity-60" />
      </div>
    </Card>
  );
}
