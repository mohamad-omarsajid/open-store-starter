"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { siteDefaults, type SiteConfig } from "@/config/site";
import { ConfirmButton } from "../confirm";
import { SubmitFeedback, useAdminMode, useAdminSubmit, useAdminToast, useUnsavedGuard } from "../form-kit";
import { resetSitePart, submitSite, type SitePart } from "../submit";
import { Icon, btn } from "../ui";
import { normalizeSite } from "./normalize";
import { validateSite, type SiteProblem } from "./validate";
import type { TaxItem } from "../taxonomy-editor";

export type CatalogTiles = { categories: TaxItem[]; departments: TaxItem[] };

type Ctx = {
  draft: SiteConfig;
  /** Live catalogue tiles (saved on their own, not part of the site draft). */
  catalog: CatalogTiles;
  update: (fn: (d: SiteConfig) => SiteConfig) => void;
  problems: SiteProblem[];
  /** Show field errors only after the first save attempt. */
  showErrors: boolean;
  errorFor: (field: string) => string | null;
  resetPart: (part: SitePart) => Promise<string | null>;
};

const SiteCtx = createContext<Ctx | null>(null);
type ErrorsCtx = Pick<Ctx, "problems" | "showErrors" | "errorFor">;
const ErrCtx = createContext<ErrorsCtx | null>(null);

export function useSite() {
  const c = useContext(SiteCtx);
  if (!c) throw new Error("useSite must be used inside AppearanceProvider");
  return c;
}

/** Only the error state: fields use this, so they don't re-render on every keystroke elsewhere. */
export function useSiteErrors() {
  const c = useContext(ErrCtx);
  if (!c) throw new Error("useSiteErrors must be used inside AppearanceProvider");
  return c;
}

const noError = () => null;

/** True when any part of the draft differs from the saved one (only changed parts are compared in full). */
function differs(a: SiteConfig, b: SiteConfig) {
  if (a === b) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof SiteConfig>;
  for (const k of keys) if (a[k] !== b[k] && JSON.stringify(a[k]) !== JSON.stringify(b[k])) return true;
  return false;
}

const pageNames: Record<SiteProblem["page"], string> = {
  intro: "Opening animation",
  brand: "Brand",
  theme: "Theme",
  home: "Home page sections",
  announcement: "Announcement bar",
  navigation: "Navigation & footer",
  seo: "SEO & texts",
};

/** Server error paths (e.g. "hero.slides.0.alt") → the editor's field ids and page. */
function fromServer(path: string, message: string): SiteProblem {
  const field = path
    .replace(/^hero\.slides\.(\d+)/, "hero.$1")
    .replace(/^homepage\.(\d+)/, "home.$1")
    .replace(/^announcement\.messages\.\d+$/, "announcement.messages");
  const head = path.split(".")[0];
  const page: SiteProblem["page"] =
    head === "intro" || head === "brand" || head === "theme" || head === "announcement"
      ? head
      : head === "hero" || head === "homepage"
        ? "home"
        : head === "navigation" || head === "footer"
          ? "navigation"
          : "seo";
  return { page, field, message };
}

/**
 * One shared draft for every Appearance page: switch between Brand, Theme,
 * Home page… without losing edits, then save everything in one go.
 */
export function AppearanceProvider({
  initial: raw,
  catalog: rawCatalog,
  children,
}: {
  initial: SiteConfig;
  catalog?: CatalogTiles;
  children: React.ReactNode;
}) {
  // Older saves may miss lists; repair them once so every editor can rely on arrays.
  const [initial] = useState(() => normalizeSite(raw));
  const catalog = useMemo<CatalogTiles>(
    () => ({ categories: rawCatalog?.categories ?? [], departments: rawCatalog?.departments ?? [] }),
    [rawCatalog?.categories, rawCatalog?.departments],
  );
  const mode = useAdminMode();
  const toast = useAdminToast();
  const [baseline, setBaseline] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [serverProblems, setServerProblems] = useState<SiteProblem[]>([]);
  const [justSaved, setJustSaved] = useState(false);
  const save = useAdminSubmit(
    async (input: SiteConfig, code: string | undefined, m: "preview" | "live") => {
      const r = await submitSite(input, code, m);
      if (r.ok) {
        setBaseline(input);
        setServerProblems([]);
        setJustSaved(true);
      } else if (r.details?.length) {
        setServerProblems(r.details.map((d) => fromServer(d.path, d.message)));
        setShowErrors(true);
      }
      return r;
      // The draft already is what was saved, so there's no server data to reload.
    },
    { refresh: false },
  );

  // Typing and dragging stay instant: the unsaved check and validation follow a moment
  // behind (React runs them when the browser is free), and only for the changed parts.
  const lazy = useDeferredValue(draft);
  const dirty = useMemo(() => differs(lazy, baseline), [lazy, baseline]);
  const local = useMemo(() => validateSite(lazy), [lazy]);
  const problems = useMemo(() => [...local, ...serverProblems.filter((s) => !local.some((l) => l.field === s.field))], [local, serverProblems]);
  useUnsavedGuard(dirty, "/admin/appearance");

  // Kept in a ref so update() never changes identity.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  // Every editor updates immutably (spreads), so the draft is never deep-copied here:
  // unchanged parts keep their identity, which keeps re-renders and comparisons cheap.
  const update = useCallback((fn: (d: SiteConfig) => SiteConfig) => {
    setDraft((d) => fn(d));
    setJustSaved(false);
    if (saveRef.current.state.kind === "done") saveRef.current.reset();
  }, []);
  const errorFor = useMemo(() => (showErrors ? (field: string) => problems.find((p) => p.field === field)?.message ?? null : noError), [showErrors, problems]);
  const errors = useMemo<ErrorsCtx>(() => ({ problems, showErrors, errorFor }), [problems, showErrors, errorFor]);

  const value: Ctx = {
    draft,
    catalog,
    update,
    problems,
    showErrors,
    errorFor,
    resetPart: async (part) => {
      const r = await resetSitePart(part, mode);
      if (!r.ok) return r.message;
      // Live answers carry the whole saved config; repair it the same way before using one part.
      const fresh = r.site ? normalizeSite(r.site)[part] : structuredClone(siteDefaults[part]);
      // Live: that part is saved already, so it is also the new baseline.
      if (r.site) setBaseline((b) => ({ ...b, [part]: structuredClone(fresh) }));
      setDraft((d) => ({ ...d, [part]: structuredClone(fresh) }));
      toast(r.site ? "Reset to default and saved." : "Reset to default in the draft.");
      return null;
    },
  };

  const byPage = problems.reduce<Record<string, number>>((m, p) => ((m[p.page] = (m[p.page] ?? 0) + 1), m), {});

  return (
    <SiteCtx.Provider value={value}>
      <ErrCtx.Provider value={errors}>{children}</ErrCtx.Provider>
      {dirty || save.state.kind !== "idle" ? (
        <div className="sticky bottom-3 z-30 mt-8">
          <div
            role="region"
            aria-label="Unsaved changes"
            className="animate-fade rounded-[20px] border-2 border-ink bg-white p-3 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.35)] sm:px-5"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="min-w-0 flex-1 font-semibold">{dirty ? "Unsaved changes" : justSaved ? "Saved. The shop shows it now." : "All changes saved"}</p>
              {!dirty && justSaved ? (
                <Link href="/" target="_blank" rel="noopener" className={btn.secondary}>
                  <Icon name="external" className="h-5 w-5" />
                  View store
                </Link>
              ) : null}
              {dirty ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(baseline);
                      setShowErrors(false);
                      setServerProblems([]);
                      save.reset();
                    }}
                    className={btn.secondary}
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={save.pending}
                    onClick={() => {
                      setShowErrors(true);
                      setServerProblems([]);
                      // Check the very latest draft (validation above may be a moment behind).
                      if (validateSite(draft).length) return;
                      save.run(draft);
                    }}
                    className={btn.primary}
                  >
                    {save.pending ? "Saving…" : "Save"}
                  </button>
                </>
              ) : null}
            </div>
            {showErrors && problems.length ? (
              <div role="alert" className="mt-2 text-sm">
                <p className="font-semibold text-alert-ink">
                  {problems.length === 1 ? "1 thing needs" : `${problems.length} things need`} fixing before saving:
                </p>
                <ul className="mt-1 flex flex-wrap gap-x-3">
                  {Object.entries(byPage).map(([page, n]) => (
                    <li key={page}>
                      <Link href={`/admin/appearance/${page}`} className="rounded font-semibold underline underline-offset-4">
                        {pageNames[page as SiteProblem["page"]]} ({n})
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {save.state.kind === "done" && save.state.tone === "error" && serverProblems.length ? null : <SubmitFeedback s={save} />}
          </div>
        </div>
      ) : null}
    </SiteCtx.Provider>
  );
}

/** Field-level problems for this page, listed at the top once the owner has tried to save. */
export function PageProblems({ page }: { page: SiteProblem["page"] }) {
  const { problems, showErrors } = useSite();
  const mine = problems.filter((p) => p.page === page);
  if (!showErrors || !mine.length) return null;
  return (
    <div role="alert" className="mb-4 rounded-2xl bg-alert/10 px-4 py-3 text-[15px] text-alert-ink">
      <p className="font-semibold">Fix these to save:</p>
      <ul className="mt-1 list-disc pl-5">
        {mine.map((p) => (
          <li key={p.field}>{p.message}</li>
        ))}
      </ul>
    </div>
  );
}

/** "Reset to default" for one part of the config, with a confirmation. Live mode saves the reset at once. */
export function ResetPart({ part, label }: { part: SitePart; label: string }) {
  const { resetPart } = useSite();
  const mode = useAdminMode();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <ConfirmButton
        label="Reset to default"
        title={`Reset ${label}?`}
        body={
          <p>
            {label} goes back to how the store first looked.{" "}
            {mode === "live"
              ? "This is saved straight away and shows on the shop. Your other unsaved changes stay in the draft."
              : "Your other changes stay, and nothing is saved until you press Save."}
          </p>
        }
        confirmLabel={`Reset ${label.toLowerCase()}`}
        onConfirm={async () => setError(await resetPart(part))}
        className={btn.small}
        tone="neutral"
      />
      {error ? (
        <span role="alert" className="text-sm font-semibold text-alert-ink">
          {error}
        </span>
      ) : null}
    </span>
  );
}
