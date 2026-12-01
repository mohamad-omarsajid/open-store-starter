"use client";

import { useEffect, useId, useRef, useState } from "react";
import { btn } from "./ui";

/**
 * A button that asks first. The dialog says what will happen; the confirm
 * button repeats the action ("Delete coupon"), so nobody confirms blindly.
 * Esc or Cancel closes it; focus returns to the button.
 */
export function ConfirmButton({
  label,
  title,
  body,
  confirmLabel,
  onConfirm,
  disabled,
  className = btn.danger,
  tone = "danger",
}: {
  label: React.ReactNode;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  tone?: "danger" | "neutral";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button ref={opener} type="button" disabled={disabled} onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-b`}
        onClose={() => {
          setOpen(false);
          opener.current?.focus();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="m-auto w-[min(440px,calc(100vw-32px))] rounded-[24px] bg-white p-0 text-ink backdrop:bg-ink/40"
      >
        <div className="p-6">
          <h2 id={`${id}-t`} className="font-display text-xl font-bold tracking-[-0.02em]">
            {title}
          </h2>
          <div id={`${id}-b`} className="mt-2 text-[15px] text-ink/75">
            {body}
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={btn.secondary}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
              className={tone === "danger" ? `${btn.primary} !bg-alert-ink hover:!bg-alert` : btn.primary}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
