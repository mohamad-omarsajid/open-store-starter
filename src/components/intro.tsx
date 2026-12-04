"use client";

import { useEffect, useId, useState } from "react";
import { resolveIntro, type SiteConfig } from "@/config/site";

type IntroConfig = SiteConfig["intro"];

const HEX = /^#[0-9a-f]{6}$/i;
const SESSION_KEY = "store:intro-seen";

/** Wave path for the water fill: two periods per width so it can loop by sliding half its length. */
function wave(w: number, amp: number) {
  const step = w / 4;
  let d = `M0 ${amp}`;
  for (let x = 0; x < w * 2; x += step * 2) d += ` Q ${x + step / 2} 0 ${x + step} ${amp} T ${x + step * 2} ${amp}`;
  return `${d} V 400 H 0 Z`;
}

/**
 * Opening animation (set in /admin → Appearance → Opening animation).
 * What it shows (name, logo image, or both) normally follows the brand logo;
 * each of those has its own styles, and water works for all three.
 *
 * Pure CSS, rendered on the server so it covers the page from the first
 * paint; script only removes it when it's done. Never on in-app navigation.
 * Reduced motion: a quick fade instead.
 *
 * `preview` renders it inside its parent box instead of full screen. The admin
 * style cards and the big preview use this same component, so what the owner
 * sees there is exactly what shoppers see.
 */
export function Intro({
  config,
  brand,
  preview = false,
  onDone,
}: {
  config: IntroConfig;
  brand: Pick<SiteConfig["brand"], "name" | "logoUrl" | "logoMode">;
  preview?: boolean;
  onDone?: () => void;
}) {
  const [gone, setGone] = useState(false);
  const uid = useId().replace(/:/g, "");
  const dur = Math.min(5, Math.max(1.2, config.durationSeconds || 2.6));
  const text = (config.text || brand.name).slice(0, 40);
  const { shows, style, logo } = resolveIntro(config, brand as SiteConfig["brand"]);
  const bg = HEX.test(config.background) ? config.background : "#ffffff";
  const fg = HEX.test(config.color) ? config.color : "#111111";

  useEffect(() => {
    if (!preview) {
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {}
      // Skipped by the pre-paint script (seen this visit): drop it straight away.
      if (document.documentElement.dataset.introSkip === "1") {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off: the intro was skipped before paint
        setGone(true);
        return;
      }
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(
      () => {
        setGone(true);
        if (!preview) document.documentElement.dataset.intro = "done";
        onDone?.();
      },
      (reduce ? 0.6 : dur) * 1000 + 80,
    );
    return () => clearTimeout(t);
  }, [dur, preview, onDone]);

  if ((!config.enabled && !preview) || gone) return null;

  const name = <Word style={style} text={text} uid={uid} />;
  const mark = logo ? <Logo style={style} src={logo} label={brand.name} /> : null;

  const body =
    shows === "text" ? (
      name
    ) : shows === "logo" ? (
      mark
    ) : (
      <div className={`intro-both intro-both-${style === "side" ? "row" : "col"}`}>
        {mark}
        <div className="intro-both-name">{name}</div>
      </div>
    );

  return (
    <div
      className={`intro ${preview ? "intro-preview" : ""} intro-${style}`}
      style={{ ["--intro-dur" as string]: `${dur}s`, ["--intro-bg" as string]: bg, ["--intro-fg" as string]: fg }}
      aria-hidden={preview ? undefined : true}
      role={preview ? "img" : undefined}
      aria-label={preview ? `Opening animation preview: ${text}` : undefined}
    >
      <div className="intro-stage">{body}</div>
    </div>
  );
}

/** The name. Water fills the letters through an SVG clip; the other styles animate each letter. */
/** The intro's text colour (a CSS variable, so dark mode can swap it). */
const FG = "var(--intro-fg)";

function Word({ style, text, uid }: { style: SiteConfig["intro"]["style"]; text: string; uid: string }) {
  if (style === "water") {
    const fs = 100;
    const w = Math.max(240, Math.round(text.length * fs * 0.62));
    const h = 140;
    const clip = `intro-clip-${uid}`;
    const font = { fontFamily: "var(--font-heading)", letterSpacing: "-0.03em" };
    return (
      <svg className="intro-svg" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={text}>
        <defs>
          <clipPath id={clip}>
            <text x="50%" y="108" textAnchor="middle" fontSize={fs} fontWeight={800} style={font}>
              {text}
            </text>
          </clipPath>
        </defs>
        <text x="50%" y="108" textAnchor="middle" fontSize={fs} fontWeight={800} fill="none" strokeOpacity={0.25} strokeWidth={1.5} style={{ ...font, stroke: FG }}>
          {text}
        </text>
        <g clipPath={`url(#${clip})`}>
          <g className="intro-water-rise">
            <path className="intro-wave intro-wave-back" d={wave(w, 10)} fillOpacity={0.45} style={{ fill: FG }} />
            <path className="intro-wave" d={wave(w, 12)} style={{ fill: FG }} />
          </g>
        </g>
      </svg>
    );
  }
  // Letter by letter: the delay of each letter is spread over the first third of the animation.
  const chars = [...text];
  return (
    <p className="intro-word" style={{ color: FG }} aria-label={text}>
      {chars.map((c, i) => (
        <span key={i} aria-hidden className="intro-ch" style={{ ["--i" as string]: i, ["--n" as string]: chars.length }}>
          {c === " " ? " " : c}
        </span>
      ))}
    </p>
  );
}

/** The logo image. Water uses it as a mask and fills it with the wave colour. */
function Logo({ style, src, label }: { style: SiteConfig["intro"]["style"]; src: string; label: string }) {
  if (style === "water") {
    const mask = { WebkitMaskImage: `url("${src}")`, maskImage: `url("${src}")` } as React.CSSProperties;
    return (
      <div className="intro-logo" role="img" aria-label={label}>
        {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo, faint outline under the fill */}
        <img src={src} alt="" className="intro-logo-ghost" />
        <div className="intro-logo-mask" style={mask}>
          <div className="intro-logo-water" style={{ background: "var(--intro-fg)" }} />
        </div>
      </div>
    );
  }
  return (
    <div className="intro-logo" role="img" aria-label={label}>
      {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo of unknown size/format */}
      <img src={src} alt="" className="intro-logo-img" />
    </div>
  );
}
