"use client";

import { useId, useState } from "react";
import { btn, input } from "./ui";

const split = (v: string) =>
  v
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Search keywords as removable chips. Stored as one comma-separated string.
 * Type a word and press Enter (or a comma) to add it.
 */
export function KeywordsInput({
  label = "Search keywords",
  value,
  onChange,
  hint,
  max = 20,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  max?: number;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const words = split(value);

  function add(raw: string) {
    const fresh = split(raw).filter((w) => !words.some((x) => x.toLowerCase() === w.toLowerCase()));
    if (!fresh.length) return setText("");
    onChange([...words, ...fresh].slice(0, max).join(", "));
    setText("");
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {words.length ? (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label={`${label} added`}>
          {words.map((w) => (
            <li key={w} className="inline-flex items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-1 text-sm font-semibold">
              {w}
              <button
                type="button"
                onClick={() => onChange(words.filter((x) => x !== w).join(", "))}
                aria-label={`Remove ${w}`}
                className="grid h-7 w-7 place-items-center rounded-full hover:bg-line"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                  <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          id={id}
          value={text}
          disabled={words.length >= max}
          onChange={(e) => {
            const v = e.target.value;
            if (v.includes(",")) add(v);
            else setText(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(text);
            }
          }}
          aria-describedby={`${id}-h`}
          placeholder={words.length >= max ? "That's the most keywords" : "Type a word, then press Enter"}
          className={input}
        />
        <button type="button" onClick={() => add(text)} disabled={!text.trim()} className={`${btn.small} shrink-0`}>
          Add
        </button>
      </div>
      <p id={`${id}-h`} className="mt-1 text-sm text-ink/60">
        {hint ?? "Words people might search for. Each one appears as a chip; remove any with ×."}
      </p>
    </div>
  );
}
