"use client";

import { useId, useRef, useState } from "react";
import { Notice, useAdminMode } from "./form-kit";
import { a } from "./strings";
import { btn, input } from "./ui";
import { sized } from "@/lib/image-loader";

const MAX_BYTES = 8 * 1024 * 1024; // the server's limit too

/** An https:// image link, or a file uploaded here (/uploads/…). */
export const isImageUrl = (v: string) => /^https:\/\/\S+$/.test(v) || /^\/uploads\/\S+$/.test(v);

/**
 * One image: upload a file (with progress) or paste a URL, see a preview, remove it.
 * Upload goes to POST /api/admin/uploads (multipart `file`, answers { url, width, height }).
 * In preview mode (no database) uploading is blocked; pasting a URL still works in the draft.
 */
export function ImageField({
  label,
  value,
  onChange,
  hint,
  error,
  previewClass = "aspect-[16/9]",
  objectPosition,
  onPickFocus,
}: {
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  hint?: React.ReactNode;
  error?: string | null;
  /** Tailwind classes for the preview box shape. */
  previewClass?: string;
  objectPosition?: string;
  /** If given, clicking the preview picks a focus point ("x% y%"). */
  onPickFocus?: (pos: string) => void;
}) {
  const mode = useAdminMode();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [urlErr, setUrlErr] = useState<string | null>(null);

  function upload(file: File) {
    setProblem(null);
    if (mode !== "live") return setProblem(`${a.previewSave} Paste an image URL instead to try it in the draft.`);
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return setProblem("Use a JPG, PNG, WebP or AVIF image (SVG and GIF can't be uploaded).");
    if (file.size > MAX_BYTES) return setProblem("That image is over 8 MB. Make it smaller and try again.");
    const body = new FormData();
    body.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/uploads");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      const res = xhr.response as { url?: string; error?: { code?: string; message?: string } } | null;
      if (xhr.status >= 200 && xhr.status < 300 && res?.url) onChange(res.url);
      else if (res?.error?.code === "2fa_fresh_required" || res?.error?.code === "2fa_required")
        setProblem("Uploads need a recent authenticator check. Save any change that asks for a code, then try again.");
      else if (xhr.status === 415) setProblem("That file type can't be used. Upload a JPG, PNG, WebP or AVIF image.");
      else if (xhr.status === 413) setProblem("That image is over 8 MB. Make it smaller and try again.");
      else if (xhr.status === 429) setProblem("Too many uploads in a short time. Wait a minute, then try again.");
      else setProblem(res?.error?.message ?? "The upload failed. Check your connection and try again.");
    };
    xhr.onerror = () => {
      setProgress(null);
      setProblem("The upload failed. Check your connection and try again.");
    };
    setProgress(0);
    xhr.send(body);
  }

  return (
    <div>
      <p id={`${id}-l`} className="mb-1 text-sm font-semibold">
        {label}
      </p>
      {value ? (
        <div className={`relative w-full overflow-hidden rounded-2xl bg-surface ${previewClass}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- any URL the owner pastes, shown as-is */}
          <img src={sized(value, 640)} alt="" className="h-full w-full object-cover" style={{ objectPosition }} />
          {onPickFocus ? (
            <button
              type="button"
              aria-label="Pick the focus point: click the most important part of the photo"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const x = Math.round(((e.clientX - r.left) / r.width) * 100);
                const y = Math.round(((e.clientY - r.top) / r.height) * 100);
                onPickFocus(`${Math.min(100, Math.max(0, x))}% ${Math.min(100, Math.max(0, y))}%`);
              }}
              className="absolute inset-0 cursor-crosshair"
            >
              {objectPosition ? (
                <span
                  aria-hidden
                  className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_2px_rgba(0,0,0,0.5)]"
                  style={{ left: objectPosition.split(" ")[0], top: objectPosition.split(" ")[1] }}
                />
              ) : null}
            </button>
          ) : null}
        </div>
      ) : (
        <div className={`grid w-full place-items-center rounded-2xl border-2 border-dashed border-line text-sm text-ink/55 ${previewClass}`}>No image</div>
      )}
      {progress !== null ? (
        <div className="mt-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-labelledby={`${id}-l`}>
          <div className="h-2 overflow-hidden rounded-full bg-surface">
            <div className="h-full bg-ink transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-sm text-ink/65">Uploading… {progress}%</p>
        </div>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
        <button type="button" disabled={progress !== null} onClick={() => fileRef.current?.click()} className={btn.small}>
          {value ? "Replace…" : "Upload…"}
        </button>
        {value ? (
          <button type="button" onClick={() => onChange(null)} className={`${btn.small} text-alert-ink`}>
            Remove
          </button>
        ) : null}
      </div>
      <div className="mt-2 flex gap-2">
        <label htmlFor={`${id}-url`} className="sr-only">
          {label}: image URL
        </label>
        <input
          id={`${id}-url`}
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="…or paste an image URL (https://)"
          aria-invalid={urlErr ? true : undefined}
          aria-describedby={urlErr ? `${id}-uerr` : undefined}
          className={`${input} min-h-10 text-[15px]`}
        />
        <button
          type="button"
          onClick={() => {
            const v = url.trim();
            if (!isImageUrl(v)) return setUrlErr("Use a full https:// link to an image (or upload one).");
            setUrlErr(null);
            onChange(v);
            setUrl("");
          }}
          className={`${btn.small} shrink-0`}
        >
          Use URL
        </button>
      </div>
      {urlErr ? (
        <p id={`${id}-uerr`} className="mt-1 text-sm font-semibold text-alert-ink">
          {urlErr}
        </p>
      ) : null}
      {hint ? <p className="mt-1 text-sm text-ink/60">{hint}</p> : null}
      {error ? <p className="mt-1 text-sm font-semibold text-alert-ink">{error}</p> : null}
      {problem ? <Notice tone={problem.startsWith(a.previewSave) ? "info" : "error"}>{problem}</Notice> : null}
    </div>
  );
}
