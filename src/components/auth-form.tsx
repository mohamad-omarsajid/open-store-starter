"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { authClient } from "./auth-client";
import { safeNext } from "./safe-next";

type Mode = "signin" | "signup";

const NOT_CONNECTED = "Sign-in isn't connected yet: this preview has no database. Everything else in the store works.";

/**
 * Email + password and Google sign-in. Used on /signin and inline at the
 * checkout gate (BRD: guests sign in only at checkout, then come straight back).
 * The server enforces lockouts, the admin email rule and captcha; this form
 * just shows what it says.
 */
export function AuthForm({
  next,
  connected,
  compact = false,
  googleEnabled = false,
}: {
  next?: string;
  connected: boolean;
  compact?: boolean;
  /** Google keys are set on the server; otherwise the button is hidden */
  googleEnabled?: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [mode, setMode] = useState<Mode>("signin");
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [error, setError] = useState<string | null>(connected ? null : NOT_CONNECTED);
  const [showPw, setShowPw] = useState(false);
  const target = safeNext(next);

  const done = async () => {
    // Move this device's guest cart + wishlist into the account (BRD: nothing is lost).
    try {
      const saved = JSON.parse(localStorage.getItem("store:v1") ?? "{}") as { cart?: { variantId: string; qty: number }[]; wishlist?: string[] };
      sessionStorage.setItem("store:merged", "1"); // MergeOnce skips it then
      await fetch("/api/merge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cart: (saved.cart ?? []).map(({ variantId, qty }) => ({ variantId, qty })),
          wishlist: saved.wishlist ?? [],
        }),
      });
    } catch {
      // Not fatal: the device copy is still there and checkout sends it again.
    }
    window.dispatchEvent(new Event("store:auth"));
    router.replace(target);
    router.refresh();
  };

  // Say what actually went wrong: "no database" only when the server says so.
  const fail = (e: { status?: number; message?: string; code?: string } | null | undefined) => {
    if (!e) setError("We couldn't reach the store. Check your connection and try again.");
    else if (e.code === "not_configured" || e.status === 503) setError(NOT_CONNECTED);
    else if (e.code === "PROVIDER_NOT_FOUND") setError("Google sign-in isn't set up on this store yet. Use your email and password instead.");
    else if (e.status === 429) setError("Too many tries. Wait a few minutes, then try again.");
    else if (e.status === 401 || e.code === "INVALID_EMAIL_OR_PASSWORD") setError("That email and password don't match. Check them and try again.");
    else if (e.status && e.status >= 500) setError("Something went wrong on our side. Please try again in a moment.");
    else setError(e.message || "That didn't work. Check your details and try again.");
  };

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!connected) return setError(NOT_CONNECTED);
    const f = new FormData(ev.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    setBusy("email");
    setError(null);
    try {
      const res =
        mode === "signin"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ email, password, name: String(f.get("name") ?? "").trim() });
      if (res.error) fail(res.error);
      else await done();
    } catch {
      fail(null);
    } finally {
      setBusy(null);
    }
  }

  /** Sends a reset link to the email typed above (same answer whether or not the account exists). */
  async function forgot() {
    if (!connected) return setError(NOT_CONNECTED);
    const email = (document.getElementById(`${id}-email`) as HTMLInputElement | null)?.value.trim() ?? "";
    if (!email || !email.includes("@")) return setError("Type your email above first, then press “Forgot password?”.");
    setBusy("email");
    setError(null);
    try {
      const res = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
      if (res?.error && res.error.status === 429) fail(res.error);
      else setError(`If an account exists for ${email}, we've emailed a link to reset the password.`);
    } catch {
      fail(null);
    } finally {
      setBusy(null);
    }
  }

  async function google() {
    if (!connected) return setError(NOT_CONNECTED);
    if (!googleEnabled) {
      return setError(
        "Google sign-in isn't switched on yet. The store owner adds Google keys (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET) as shown in the README, then restarts the store. Until then, use your email and password.",
      );
    }
    setBusy("google");
    setError(null);
    try {
      const res = await authClient.signIn.social({ provider: "google", callbackURL: target });
      if (res?.error) fail(res.error);
    } catch {
      fail(null);
    } finally {
      setBusy(null);
    }
  }

  const input = "h-13 w-full border-2 border-line bg-surface px-4 text-base outline-none transition-colors placeholder:text-ink/40 focus:border-brand";

  return (
    <div>
      {/* Sign in / Create account: an underline that slides between the two */}
      <div role="tablist" aria-label="Account" className="relative grid grid-cols-2 border-b border-line text-[13px] font-semibold uppercase tracking-[0.1em]">
        <span
          aria-hidden
          className="absolute -bottom-px left-0 h-0.5 w-1/2 bg-ink transition-transform duration-300 ease-[var(--ease-soft)]"
          style={{ transform: mode === "signup" ? "translateX(100%)" : undefined }}
        />
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              if (connected) setError(null);
            }}
            className={`relative h-12 transition-colors ${mode === m ? "text-ink" : "text-ink/45 hover:text-ink"}`}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      {/* Only when the owner has added Google keys; otherwise email is the one way in. */}
      {googleEnabled ? (
        <>
        <button
          type="button"
          onClick={google}
          disabled={busy !== null}
          className="mt-5 flex h-13 w-full items-center justify-center gap-3 border-2 border-line bg-surface font-semibold transition-colors hover:border-ink disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
            <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
            <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
            <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8z" />
            <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
          </svg>
          {busy === "google" ? "Opening Google…" : "Continue with Google"}
        </button>

        <div className="my-5 flex items-center gap-3 text-sm text-ink/50" aria-hidden>
          <span className="h-px flex-1 bg-line" />
          or with email
          <span className="h-px flex-1 bg-line" />
        </div>
        </>
      ) : null}

      <form onSubmit={onSubmit} className="grid gap-3" noValidate={false}>
        {mode === "signup" ? (
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-name`} className="text-sm font-semibold">
              Your name
            </label>
            <input id={`${id}-name`} name="name" required autoComplete="name" className={input} />
          </div>
        ) : null}
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-email`} className="text-sm font-semibold">
            Email
          </label>
          <input id={`${id}-email`} name="email" type="email" required autoComplete="email" inputMode="email" className={input} placeholder="you@example.com" />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-pw`} className="text-sm font-semibold">
            Password
          </label>
          <div className="relative">
            <input
              id={`${id}-pw`}
              name="password"
              type={showPw ? "text" : "password"}
              required
              minLength={mode === "signup" ? 10 : undefined}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className={`${input} pr-20`}
              aria-describedby={mode === "signup" ? `${id}-pw-hint` : undefined}
            />
            <button
              type="button"
              onClick={() => setShowPw((s) => !s)}
              className="absolute right-2 top-1/2 h-9 -translate-y-1/2 px-3 text-sm font-semibold text-ink/70 hover:bg-surface"
              aria-pressed={showPw}
            >
              {showPw ? "Hide" : "Show"}
            </button>
          </div>
          {mode === "signup" ? (
            <p id={`${id}-pw-hint`} className="text-sm text-ink/60">
              At least 10 characters.
            </p>
          ) : (
            <button type="button" onClick={forgot} className="justify-self-start text-sm text-ink/70 underline underline-offset-4 hover:text-ink">
              Forgot password?
            </button>
          )}
        </div>

        <p role="alert" aria-live="polite" className={error ? " bg-accent-soft p-3.5 text-sm" : "sr-only"}>
          {error}
        </p>

        <button
          type="submit"
          disabled={busy !== null}
          className="mt-1 h-14 bg-ink text-base font-bold text-white transition-[background-color,transform] hover:bg-brand active:scale-[.98] disabled:opacity-60"
        >
          {busy === "email" ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      {!compact ? <p className="mt-5 text-sm text-ink/60">Your cart and wishlist on this device move into your account when you sign in.</p> : null}
    </div>
  );
}
