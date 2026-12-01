"use client";

import { useCallback, useState } from "react";
import { introStyles, type SiteConfig } from "@/config/site";
import { Intro } from "@/components/intro";
import { Field, Toggle } from "../form-kit";
import { ImageField } from "../image-field";
import { Panel, btn, input } from "../ui";
import { ColorInput } from "./fields";
import { PageProblems, ResetPart, useSite } from "./provider";
import { contrast } from "./validate";

/** Tiny looping sketches of each style for the picker cards (the real one plays below). */
const miniCss = `
.mi { position: relative; display: grid; place-items: center; height: 72px; overflow: hidden; border-radius: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; font-size: 15px; }
.mi-water span { background: linear-gradient(to top, var(--mi-fg) 50%, transparent 50%) 0 0 / 100% 200% no-repeat; -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: 1px var(--mi-fg); animation: mi-water 2.4s ease-in-out infinite; }
@keyframes mi-water { 0% { background-position: 0 0; } 60%,100% { background-position: 0 100%; } }
.mi-draw span { color: transparent; -webkit-text-stroke: 1px var(--mi-fg); animation: mi-draw 2.4s ease-in-out infinite; }
@keyframes mi-draw { 0%,40% { color: transparent; } 70%,100% { color: var(--mi-fg); } }
.mi-reveal span { display: inline-block; animation: mi-reveal 2.4s cubic-bezier(.2,.8,.2,1) infinite; }
.mi-reveal::after { content: ""; position: absolute; left: 25%; right: 25%; top: calc(50% + 12px); height: 1px; background: var(--mi-fg); opacity: .4; }
@keyframes mi-reveal { 0% { transform: translateY(120%); } 35%,100% { transform: none; } }
.mi-fade span { animation: mi-fade 2.4s ease-out infinite; }
@keyframes mi-fade { 0% { opacity: 0; transform: scale(.85); } 50%,100% { opacity: 1; transform: none; } }
.mi-curtain::before, .mi-curtain::after { content: ""; position: absolute; top: 0; bottom: 0; width: 50%; background: var(--mi-fg); animation: mi-curtain 2.4s ease-in-out infinite; }
.mi-curtain::before { left: 0; transform-origin: left; }
.mi-curtain::after { right: 0; transform-origin: right; }
@keyframes mi-curtain { 0%,45% { transform: scaleX(0); } 70% { transform: scaleX(1); } 100% { transform: scaleX(0); } }
`;

export function IntroEditor() {
  const { draft, update, errorFor } = useSite();
  const it = draft.intro;
  const set = (patch: Partial<SiteConfig["intro"]>) => update((d) => ({ ...d, intro: { ...d.intro, ...patch } }));
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Stable callback: the animation restarts if onDone changes identity.
  const done = useCallback(() => setPlaying(false), []);
  const ratio = contrast(it.color, it.background);
  const shown = (it.text || draft.brand.name).slice(0, 14);

  return (
    <div className="space-y-6">
      <style>{miniCss}</style>
      <PageProblems page="intro" />

      <Panel title="Play preview" action={<ResetPart part="intro" label="Opening animation" />}>
        <div className="relative h-72 overflow-hidden rounded-2xl border border-line sm:h-96" style={{ background: it.background }}>
          {playing ? (
            <Intro key={run} config={it} brandName={draft.brand.name} brandLogo={draft.brand.logoUrl} preview onDone={done} />
          ) : (
            <div className="grid h-full place-items-center p-6 text-center" style={{ color: it.color }}>
              <p className="text-sm font-semibold opacity-70">{it.enabled ? "Press Play to see the animation with your draft settings." : "The animation is off, but you can still preview it."}</p>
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

      <Panel title="Opening animation">
        <Toggle
          checked={it.enabled}
          onChange={(v) => set({ enabled: v })}
          label="Show an opening animation"
          hint="Plays when someone opens the shop (a reload or arriving from a link), not when moving between pages. Skipped for people who prefer reduced motion."
        />
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-semibold">Style</legend>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {introStyles.map((s) => (
              <label key={s.id} className={`cursor-pointer rounded-2xl border-2 p-3 ${it.style === s.id ? "border-ink" : "border-line hover:border-ink/40"}`}>
                <input type="radio" name="intro-style" checked={it.style === s.id} onChange={() => set({ style: s.id })} className="sr-only" />
                <span aria-hidden className={`mi mi-${s.id}`} style={{ background: it.background, color: it.color, ["--mi-fg" as string]: it.color }}>
                  <span>{shown}</span>
                </span>
                <span className="mt-2 flex items-center gap-2 font-semibold">
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${it.style === s.id ? "border-ink" : "border-line"}`}>
                    {it.style === s.id ? <span className="h-2.5 w-2.5 rounded-full bg-ink" /> : null}
                  </span>
                  {s.label}
                </span>
                <span className="mt-0.5 block text-sm text-ink/60">{s.note}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Panel>

      <Panel title="What it shows">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Show</legend>
          <div className="flex flex-wrap gap-5 text-[15px]">
            {(
              [
                ["text", "The name as text"],
                ["logo", "A logo image"],
              ] as const
            ).map(([v, l]) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" name="intro-content" checked={it.content === v} onChange={() => set({ content: v })} className="h-5 w-5 accent-ink" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-4">
          {it.content === "text" ? (
            <Field label="Text" hint="Leave empty to use the store name. Short words work best (up to 40 characters).">
              {(a) => <input {...a} value={it.text} maxLength={40} placeholder={draft.brand.name} onChange={(e) => set({ text: e.target.value })} className={input} />}
            </Field>
          ) : (
            <ImageField
              label="Logo for the animation"
              value={it.logoUrl}
              onChange={(v) => set({ logoUrl: v })}
              error={errorFor("intro.logoUrl")}
              previewClass="h-28"
              hint={draft.brand.logoUrl ? "Leave empty to use the logo from Brand." : "No logo is set in Brand, so add one here (or show the name as text)."}
            />
          )}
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
        <Field label={`Length: ${it.durationSeconds.toFixed(1)} seconds`} hint="Shorter is kinder to shoppers in a hurry; 2–3 seconds feels right." className="mt-5">
          {(a) => (
            <input {...a} type="range" min={1.2} max={5} step={0.1} value={it.durationSeconds} onChange={(e) => set({ durationSeconds: Number(e.target.value) })} className="w-full accent-ink" />
          )}
        </Field>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-semibold">When it plays</legend>
          <div className="flex flex-col gap-2 text-[15px]">
            <label className="flex items-start gap-2">
              <input type="radio" name="intro-show" checked={it.showOn === "always"} onChange={() => set({ showOn: "always" })} className="mt-0.5 h-5 w-5 shrink-0 accent-ink" />
              <span>On every page load (each reload or arrival from a link)</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" name="intro-show" checked={it.showOn === "session"} onChange={() => set({ showOn: "session" })} className="mt-0.5 h-5 w-5 shrink-0 accent-ink" />
              <span>Once per visit (not again until the browser is closed)</span>
            </label>
          </div>
        </fieldset>
      </Panel>
    </div>
  );
}
