"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { resolveIntro, stylesFor, type SiteConfig } from "@/config/site";
import { Intro } from "@/components/intro";
import { Field } from "../form-kit";
import { ImageField } from "../image-field";
import { Panel, btn, input } from "../ui";
import { ColorInput } from "./fields";
import { PageProblems, ResetPart, useSite } from "./provider";
import { contrast } from "./validate";

type Brand = Pick<SiteConfig["brand"], "name" | "logoUrl" | "logoMode">;

/**
 * The real animation, replayed in a loop: the style cards use the same component shoppers see.
 * It only loops while on screen, and skips re-rendering when nothing it shows has changed.
 */
const LoopingIntro = memo(
  function LoopingIntro({ config, brand }: { config: SiteConfig["intro"]; brand: Brand }) {
    const [k, setK] = useState(0);
    const [visible, setVisible] = useState(false);
    const box = useRef<HTMLSpanElement>(null);
    const dur = Math.min(5, Math.max(1.2, config.durationSeconds || 2.6));
    useEffect(() => {
      const el = box.current;
      if (!el) return;
      const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
      io.observe(el);
      return () => io.disconnect();
    }, []);
    useEffect(() => {
      if (!visible) return;
      const t = setInterval(() => setK((n) => n + 1), (dur + 0.8) * 1000);
      return () => clearInterval(t);
    }, [dur, visible]);
    return (
      <span ref={box} className="absolute inset-0 block">
        {visible ? <Intro key={k} config={config} brand={brand} preview /> : null}
      </span>
    );
  },
  (a, b) =>
    JSON.stringify(a.config) === JSON.stringify(b.config) &&
    a.brand.name === b.brand.name &&
    a.brand.logoUrl === b.brand.logoUrl &&
    a.brand.logoMode === b.brand.logoMode,
);

const showOptions = [
  ["auto", "Same as my logo"],
  ["text", "The name as text"],
  ["logo", "The logo image"],
  ["both", "Logo + name"],
] as const;
const showLabel = { text: "the name as text", logo: "the logo image", both: "the logo with the name" } as const;

export function IntroEditor() {
  const { draft, update, errorFor } = useSite();
  const it = draft.intro;
  const set = (patch: Partial<SiteConfig["intro"]>) => update((d) => ({ ...d, intro: { ...d.intro, ...patch } }));
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Stable callback: the animation restarts if onDone changes identity.
  const done = useCallback(() => setPlaying(false), []);
  const ratio = contrast(it.color, it.background);
  const { shows } = resolveIntro(it, draft.brand);
  const styles = stylesFor(shows);
  const wantsLogo = it.content === "logo" || it.content === "both" || (it.content === "auto" && draft.brand.logoMode !== "text");

  return (
    <div className="space-y-6">
      <PageProblems page="intro" />

      <Panel title="Play preview" action={<ResetPart part="intro" label="Opening animation" />}>
        <div className="relative h-72 overflow-hidden rounded-2xl border border-line sm:h-96" style={{ background: it.background }}>
          {playing ? (
            <Intro key={run} config={it} brand={draft.brand} preview onDone={done} />
          ) : (
            <div className="grid h-full place-items-center p-6 text-center" style={{ color: it.color }}>
              <p className="text-sm font-semibold opacity-70">
                {it.enabled ? "Press Play to see the animation with your draft settings." : "The animation is off, but you can still preview it."}
              </p>
            </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setRun((n) => n + 1);
              setPlaying(true);
            }}
            className={btn.primary}
          >
            {playing ? "Play again" : "Play preview"}
          </button>
          <p className="text-sm text-ink/60">Plays the real animation, {it.durationSeconds.toFixed(1)} s, exactly as shoppers will see it.</p>
        </div>
      </Panel>

      <Panel title="What it shows">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Show</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
            {showOptions.map(([v, l]) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" name="intro-content" checked={it.content === v} onChange={() => set({ content: v })} className="h-5 w-5 accent-ink" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="mt-2 text-sm text-ink/60">
          Now showing {showLabel[shows]}.{it.content === "auto" ? " Follows the logo choice in Brand." : ""}
          {wantsLogo && shows === "text" ? " There is no logo image yet, so the name is shown instead." : ""}
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {shows !== "logo" ? (
            <Field label="Text" hint="Leave empty to use the store name. Short words work best (up to 40 characters).">
              {(a) => (
                <input {...a} value={it.text} maxLength={40} placeholder={draft.brand.name} onChange={(e) => set({ text: e.target.value })} className={input} />
              )}
            </Field>
          ) : null}
          {wantsLogo ? (
            <ImageField
              label="Logo for the animation"
              value={it.logoUrl}
              onChange={(v) => set({ logoUrl: v })}
              error={errorFor("intro.logoUrl")}
              previewClass="h-28"
              hint={draft.brand.logoUrl ? "Leave empty to use the logo from Brand." : "No logo is set in Brand, so add one here (or show the name as text)."}
            />
          ) : null}
        </div>
      </Panel>

      <Panel title="Animation">
        <p className="mb-3 text-sm text-ink/60">Each card plays the real animation for {showLabel[shows]}, with your colours and length.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="Animation">
          {styles.map((s) => {
            const on = it.enabled && it.style === s.id;
            return (
              <label key={s.id} className={`cursor-pointer rounded-2xl border-2 p-3 ${on ? "border-ink" : "border-line hover:border-ink/40"}`}>
                <input type="radio" name="intro-style" checked={on} onChange={() => set({ enabled: true, style: s.id })} className="sr-only" />
                <span aria-hidden className="relative block h-40 overflow-hidden rounded-xl" style={{ background: it.background }}>
                  <LoopingIntro config={{ ...it, enabled: true, style: s.id }} brand={draft.brand} />
                </span>
                <Choice on={on} label={s.label} note={s.note} />
              </label>
            );
          })}
          <label className={`cursor-pointer rounded-2xl border-2 p-3 ${!it.enabled ? "border-ink" : "border-line hover:border-ink/40"}`}>
            <input type="radio" name="intro-style" checked={!it.enabled} onChange={() => set({ enabled: false })} className="sr-only" />
            <span aria-hidden className="grid h-40 place-items-center rounded-xl border border-dashed border-line text-sm text-ink/50">
              The shop opens straight away
            </span>
            <Choice on={!it.enabled} label="No animation" note="Skip the opening screen" />
          </label>
        </div>
      </Panel>

      <Panel title="Colours and timing">
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorInput label="Background" value={it.background} onChange={(v) => set({ background: v })} field="intro.background" />
          <ColorInput label="Name / logo and wave" value={it.color} onChange={(v) => set({ color: v })} field="intro.color" />
        </div>
        {ratio < 3 ? (
          <p className="mt-3 rounded-xl bg-alert/10 px-3 py-2 text-[15px] text-alert-ink">
            The name is hard to see on this background ({ratio.toFixed(1)}:1). Pick colours further apart.
          </p>
        ) : null}
        <Field
          label={`Length: ${it.durationSeconds.toFixed(1)} seconds`}
          hint="Shorter is kinder to shoppers in a hurry; 2–3 seconds feels right."
          className="mt-5"
        >
          {(a) => (
            <input
              {...a}
              type="range"
              min={1.2}
              max={5}
              step={0.1}
              value={it.durationSeconds}
              onChange={(e) => set({ durationSeconds: Number(e.target.value) })}
              className="w-full accent-ink"
            />
          )}
        </Field>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-semibold">When it plays</legend>
          <div className="flex flex-col gap-2 text-[15px]">
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="intro-show"
                checked={it.showOn === "always"}
                onChange={() => set({ showOn: "always" })}
                className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
              />
              <span>On every page load (each reload or arrival from a link)</span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="intro-show"
                checked={it.showOn === "session"}
                onChange={() => set({ showOn: "session" })}
                className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
              />
              <span>Once per visit (not again until the browser is closed)</span>
            </label>
          </div>
        </fieldset>
      </Panel>
    </div>
  );
}

function Choice({ on, label, note }: { on: boolean; label: string; note: string }) {
  return (
    <>
      <span className="mt-2 flex items-center gap-2 font-semibold">
        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-ink" : "border-line"}`}>
          {on ? <span className="h-2.5 w-2.5 rounded-full bg-ink" /> : null}
        </span>
        {label}
      </span>
      <span className="mt-0.5 block text-sm text-ink/60">{note}</span>
    </>
  );
}
