"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { a } from "./strings";
import type { SaveResult } from "./submit";
import { input as inputCls } from "./ui";

/** "preview" = no database; "live" = admin signed in, database connected. */
const ModeCtx = createContext<"preview" | "live">("preview");
export const AdminModeProvider = ModeCtx.Provider;
export const useAdminMode = () => useContext(ModeCtx);

// ------------------------------------------------------------------ toasts

const ToastCtx = createContext<(message: string) => void>(() => {});
export const useAdminToast = () => useContext(ToastCtx);

/** Short "Saved" messages that name what was saved. Polite live region; auto-hides. */
export function AdminToaster({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message });
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex justify-center px-4 lg:bottom-6">
        {toast ? (
          <p
            key={toast.id}
            role="status"
            className="animate-toast pointer-events-auto flex items-center gap-2 rounded-2xl bg-ink px-4 py-3 text-[15px] font-semibold text-white shadow-2xl"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            </svg>
            {toast.message}
          </p>
        ) : null}
      </div>
    </ToastCtx.Provider>
  );
}

// ------------------------------------------------------- unsaved changes

/**
 * Warns before leaving with unsaved changes: closing/reloading the tab
 * (beforeunload) and clicking an in-app link. Links whose path starts with
 * `allowPrefix` (e.g. other pages of the same editor) pass freely.
 */
export function useUnsavedGuard(dirty: boolean, allowPrefix?: string) {
  // After a successful save the form can still look "changed" until the page
  // re-renders with the saved data (or forever, for a newly created item), so a
  // save releases the guard; typing again re-arms it.
  const released = useRef(false);
  useEffect(() => {
    const onSaved = () => {
      released.current = true;
    };
    const onInput = () => {
      released.current = false;
    };
    window.addEventListener("admin:saved", onSaved);
    document.addEventListener("input", onInput, true);
    return () => {
      window.removeEventListener("admin:saved", onSaved);
      document.removeEventListener("input", onInput, true);
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (released.current) return;
      e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (released.current) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.hash) return;
      if (allowPrefix && url.pathname.startsWith(allowPrefix)) return;
      if (!window.confirm("You have unsaved changes. Leave this page and lose them?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, allowPrefix]);
}

type State = { kind: "idle" } | { kind: "pending" } | { kind: "needsCode"; error?: string } | { kind: "done"; tone: "ok" | "info" | "error"; message: string };

/**
 * Runs a form's submit function and tracks what to show: a pending state, the
 * authenticator-code step when the server asks for a fresh 2FA check, and an
 * inline notice with the outcome.
 */
export function useAdminSubmit<I>(
  fn: (input: I, code: string | undefined, mode: "preview" | "live") => Promise<SaveResult>,
  /** refresh: false when the screen already shows what was saved (skips reloading the page's server data). */
  opts: { refresh?: boolean } = {},
) {
  const mode = useAdminMode();
  const router = useRouter();
  const toast = useAdminToast();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [code, setCode] = useState("");

  async function run(input: I) {
    let sendCode: string | undefined;
    if (state.kind === "needsCode") {
      const c = code.trim();
      // A 6-digit authenticator code, or one of the one-time backup codes.
      if (!/^\d{3}\s?\d{3}$/.test(c) && !/^[A-Za-z0-9-]{8,24}$/.test(c)) {
        setState({ kind: "needsCode", error: a.stepUp.invalid });
        return;
      }
      sendCode = c.replace(/\s/g, "");
    }
    setState({ kind: "pending" });
    try {
      const r = await fn(input, sendCode, mode);
      if (r.ok) {
        setState({ kind: "done", tone: "ok", message: r.message });
        setCode("");
        toast(r.message);
        window.dispatchEvent(new Event("admin:saved"));
        // Reload the server data so the screen shows what was saved.
        if (opts.refresh !== false) router.refresh();
      } else if (r.reason === "2fa_fresh_required") {
        setState({ kind: "needsCode" });
      } else if (r.reason === "bad_code") {
        setState({ kind: "needsCode", error: r.message ?? "That code didn't match. Try the newest one." });
      } else if (r.reason === "not_wired") {
        setState({
          kind: "done",
          tone: "info",
          message: mode === "preview" ? a.previewSave : "Saving isn't connected to the database yet, so nothing was changed.",
        });
        setCode("");
      } else {
        setState({ kind: "done", tone: "error", message: r.message ?? "Something went wrong. Nothing was saved." });
      }
    } catch {
      setState({ kind: "done", tone: "error", message: "Something went wrong. Nothing was saved." });
    }
  }

  return {
    state,
    run,
    pending: state.kind === "pending",
    needsCode: state.kind === "needsCode",
    code,
    setCode,
    reset: () => setState({ kind: "idle" }),
  };
}

export type AdminSubmit = ReturnType<typeof useAdminSubmit>;

/** The authenticator-code step plus the outcome notice. Place it just above a form's buttons. */
export function SubmitFeedback({ s }: { s: Pick<AdminSubmit, "state" | "code" | "setCode"> }) {
  const id = useId();
  const st = s.state;
  return (
    <div aria-live="polite">
      {st.kind === "needsCode" ? (
        <div className="animate-fade rounded-2xl border-2 border-brand/25 bg-brand-soft/50 p-4">
          <p className="font-semibold">{a.stepUp.title}</p>
          <p className="text-sm text-ink/70">{a.stepUp.body}</p>
          <label htmlFor={id} className="mt-3 block text-sm font-semibold">
            {a.stepUp.label}
          </label>
          <input
            id={id}
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={24}
            value={s.code}
            onChange={(e) => s.setCode(e.target.value)}
            aria-invalid={st.error ? true : undefined}
            aria-describedby={st.error ? `${id}-err` : undefined}
            className={`${inputCls} mt-1 max-w-[12rem] font-mono tracking-[0.3em]`}
          />
          {st.error ? (
            <p id={`${id}-err`} className="mt-1 text-sm font-semibold text-alert-ink">
              {st.error}
            </p>
          ) : null}
        </div>
      ) : null}
      {st.kind === "done" ? <Notice tone={st.tone}>{st.message}</Notice> : null}
    </div>
  );
}

export function Notice({ tone, children }: { tone: "ok" | "info" | "error"; children: React.ReactNode }) {
  const cls = tone === "ok" ? "bg-ok-soft text-ok" : tone === "error" ? "bg-alert/10 text-alert-ink" : "bg-accent-soft text-ink";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`animate-fade mt-3 flex items-start gap-2 rounded-2xl px-4 py-3 text-[15px] font-medium ${cls}`}>
      <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 7.5v5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="12" cy="16.3" r="1.1" fill="currentColor" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/** Label + control + hint/error, wired together with ids. */
export function Field({
  label,
  hint,
  error,
  children,
  className = "",
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-err` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-ink/60">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className="mt-1 text-sm font-semibold text-alert-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Accessible on/off switch (a checkbox with role="switch"). */
export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: React.ReactNode;
  hint?: React.ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {hint ? (
          <p id={`${id}-hint`} className="text-sm text-ink/65">
            {hint}
          </p>
        ) : null}
      </div>
      <span className="relative inline-flex shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.checked)}
          className="peer h-8 w-14 cursor-pointer appearance-none rounded-full bg-line transition-colors checked:bg-brand disabled:cursor-not-allowed disabled:opacity-50"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-6"
        />
      </span>
    </div>
  );
}
