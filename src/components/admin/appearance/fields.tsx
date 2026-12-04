"use client";

import { useId } from "react";
import type { Link } from "@/config/site";
import { Field } from "../form-kit";
import { btn, input } from "../ui";
import { useSiteErrors } from "./provider";
import { HEX, LIMITS, linkHint } from "./validate";

export function TextInput({
  label,
  value,
  onChange,
  field,
  hint,
  maxLength = 200,
  rows,
  placeholder,
}: {
  label: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  field?: string;
  hint?: React.ReactNode;
  maxLength?: number;
  rows?: number;
  placeholder?: string;
}) {
  const { errorFor } = useSiteErrors();
  return (
    <Field label={label} hint={hint} error={field ? errorFor(field) : null}>
      {(a) =>
        rows ? (
          <textarea
            {...a}
            rows={rows}
            value={value}
            maxLength={maxLength}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            className={`${input} py-3`}
          />
        ) : (
          <input {...a} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={input} />
        )
      }
    </Field>
  );
}

/** Colour picker plus a hex box (either one edits the value). */
export function ColorInput({
  label,
  value,
  onChange,
  field,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  field: string;
  hint?: string;
}) {
  const { errorFor } = useSiteErrors();
  const id = useId();
  const err = errorFor(field);
  return (
    <div>
      <label htmlFor={`${id}-hex`} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}: colour picker`}
          value={HEX.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border-2 border-line bg-white p-1"
        />
        <input
          id={`${id}-hex`}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          maxLength={7}
          spellCheck={false}
          aria-invalid={err || !HEX.test(value) ? true : undefined}
          aria-describedby={hint ? `${id}-h` : undefined}
          className={`${input} font-mono uppercase`}
        />
      </div>
      {hint ? (
        <p id={`${id}-h`} className="mt-1 text-sm text-ink/60">
          {hint}
        </p>
      ) : null}
      {err ? <p className="mt-1 text-sm font-semibold text-alert-ink">{err}</p> : null}
    </div>
  );
}

/** Up/down buttons for reordering a list with the keyboard or a tap. */
export function MoveButtons({ index, length, onMove, what }: { index: number; length: number; onMove: (from: number, to: number) => void; what: string }) {
  return (
    <span className="inline-flex gap-1">
      <button type="button" disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label={`Move ${what} up`} className={`${btn.small} !px-2.5`}>
        ↑
      </button>
      <button
        type="button"
        disabled={index === length - 1}
        onClick={() => onMove(index, index + 1)}
        aria-label={`Move ${what} down`}
        className={`${btn.small} !px-2.5`}
      >
        ↓
      </button>
    </span>
  );
}

export function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

/** A list of label + link rows: add, remove, reorder. */
export function LinkListEditor({
  items,
  onChange,
  base,
  addLabel = "Add link",
  max = LIMITS.links,
}: {
  items: Link[];
  onChange: (v: Link[]) => void;
  base: string;
  addLabel?: string;
  max?: number;
}) {
  const set = (i: number, patch: Partial<Link>) => onChange(items.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div>
      <ul className="space-y-3">
        {items.map((l, i) => (
          <li key={i} className="rounded-2xl bg-surface p-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <TextInput label="Label" value={l.label} onChange={(v) => set(i, { label: v })} field={`${base}.${i}.label`} maxLength={40} />
              <TextInput
                label="Link"
                value={l.href}
                onChange={(v) => set(i, { href: v })}
                field={`${base}.${i}.href`}
                maxLength={300}
                placeholder="/shop?sale=1"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <MoveButtons index={i} length={items.length} onMove={(f, t) => onChange(move(items, f, t))} what={`link ${l.label || i + 1}`} />
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className={`${btn.small} text-alert-ink`}>
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!items.length ? <p className="text-[15px] text-ink/65">No links yet.</p> : null}
      {items.length < max ? (
        <button type="button" onClick={() => onChange([...items, { label: "", href: "/" }])} className={`${btn.small} mt-3`}>
          + {addLabel}
        </button>
      ) : (
        <p className="mt-3 text-sm text-ink/60">That&apos;s the most links a list can have ({max}).</p>
      )}
      <p className="mt-2 text-sm text-ink/55">{linkHint}.</p>
    </div>
  );
}
