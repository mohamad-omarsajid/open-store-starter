"use client";

import { useId, useState } from "react";

/**
 * Newsletter sign-up. There's no mailing-list service connected yet, so it
 * says so honestly instead of pretending to subscribe.
 * TODO(backend): POST the address to a subscribe endpoint when one exists.
 */
export function Newsletter({ title = "Get new arrivals first", compact = false }: { title?: string; compact?: boolean }) {
  const id = useId();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className={compact ? "w-full" : "mt-7 max-w-sm"}
      onSubmit={(e) => {
        e.preventDefault();
        setMsg("Thanks! Sign-ups open soon: the mailing list isn't connected in this preview.");
      }}
    >
      <label htmlFor={id} className={compact ? "sr-only" : "text-[12px] font-semibold uppercase tracking-[0.1em]"}>
        {title}
      </label>
      <div className={`${compact ? "" : "mt-3 "}flex border-b border-ink transition-[border-width] focus-within:border-b-2`}>
        <input id={id} type="email" required autoComplete="email" placeholder="Your email" className="field-bare h-11 min-w-0 flex-1 bg-transparent text-base placeholder:text-ink/40 sm:text-[14px]" />
        <button type="submit" className="px-2 text-[12px] font-semibold uppercase tracking-[0.1em] hover:opacity-60">
          Sign up
        </button>
      </div>
      <p role="status" className={msg ? "mt-2 text-[13px] text-ink/65" : "sr-only"}>{msg}</p>
    </form>
  );
}
