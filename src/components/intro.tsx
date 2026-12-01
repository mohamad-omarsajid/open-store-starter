"use client";

import { useEffect, useRef, useState } from "react";
import type { SiteConfig } from "@/config/site";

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
 * Pure CSS, rendered on the server so it covers the page from the first
 * paint; script only removes it when it's done. Shown on every full page
 * load (or once per visit); never on in-app navigation, since it lives in the
 * store layout. Reduced motion: a quick fade instead.
 * `preview` renders it inside its parent box (admin editor), not full screen.
 */
export function Intro({
  config,
  brandName,
  brandLogo,
  preview = false,
  onDone,
}: {
  config: IntroConfig;
  brandName: string;
  brandLogo: string | null;
  preview?: boolean;
  onDone?: () => void;
}) {
  const [gone, setGone] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const dur = Math.min(5, Math.max(1.2, config.durationSeconds || 2.6));
  const text = (config.text || brandName).slice(0, 40);
  const logo = config.content === "logo" ? config.logoUrl || brandLogo : null;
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

  if (!config.enabled || gone) return null;

  // Text sizing for the SVG styles: width grows with the number of characters.
  const fs = 100;
  const w = Math.max(240, Math.round(text.length * fs * 0.62));
  const h = 140;

  const body =
    logo ? (
      <LogoMark style={config.style} src={logo} fg={fg} name={brandName} />
    ) : config.style === "water" || config.style === "draw" ? (
      <svg className="intro-svg" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={text}>
        <defs>
          <clipPath id="intro-text-clip">
            <text x="50%" y="108" textAnchor="middle" fontSize={fs} fontWeight={800} style={{ fontFamily: "var(--font-heading)", letterSpacing: "-0.03em" }}>
              {text}
            </text>
          </clipPath>
        </defs>
        {config.style === "water" ? (
          <>
            <text x="50%" y="108" textAnchor="middle" fontSize={fs} fontWeight={800} fill="none" stroke={fg} strokeOpacity={0.25} strokeWidth={1.5} style={{ fontFamily: "var(--font-heading)", letterSpacing: "-0.03em" }}>
              {text}
            </text>
            <g clipPath="url(#intro-text-clip)">
              <g className="intro-water-rise">
                <path className="intro-wave intro-wave-back" d={wave(w, 10)} fill={fg} fillOpacity={0.45} />
                <path className="intro-wave" d={wave(w, 12)} fill={fg} />
              </g>
            </g>
          </>
        ) : (
          <text
            className="intro-draw"
            x="50%"
            y="108"
            textAnchor="middle"
            fontSize={fs}
            fontWeight={800}
            fill={fg}
            stroke={fg}
            strokeWidth={1.6}
            pathLength={1}
            style={{ fontFamily: "var(--font-heading)", letterSpacing: "-0.03em" }}
          >
            {text}
          </text>
        )}
      </svg>
    ) : (
      <p className={`intro-word intro-word-${config.style}`} style={{ color: fg }}>
        <span>{text}</span>
      </p>
    );

  return (
    <div
      ref={ref}
      className={`intro ${preview ? "intro-preview" : ""} intro-${config.style}`}
      style={{ ["--intro-dur" as string]: `${dur}s`, ["--intro-bg" as string]: bg, ["--intro-fg" as string]: fg }}
      aria-hidden={preview ? undefined : true}
      role={preview ? "img" : undefined}
      aria-label={preview ? `Opening animation preview: ${text}` : undefined}
    >
      {config.style === "curtain" ? (
        <>
          <span className="intro-curtain intro-curtain-top" />
          <span className="intro-curtain intro-curtain-bottom" />
        </>
      ) : null}
      <div className="intro-stage">{body}</div>
    </div>
  );
}

/** Logo version: the logo is used as a mask, so the same styles work for images. */
function LogoMark({ style, src, fg, name }: { style: IntroConfig["style"]; src: string; fg: string; name: string }) {
  const mask = { WebkitMaskImage: `url("${src}")`, maskImage: `url("${src}")` } as React.CSSProperties;
  if (style === "water") {
    return (
      <div className="intro-logo" role="img" aria-label={name}>
        {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo, faint outline under the fill */}
        <img src={src} alt="" className="intro-logo-ghost" />
        <div className="intro-logo-mask" style={mask}>
          <div className="intro-logo-water" style={{ background: fg }} />
        </div>
      </div>
    );
  }
  return (
    <div className={`intro-logo intro-logo-${style}`} role="img" aria-label={name}>
      {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo of unknown size/format */}
      <img src={src} alt="" className="intro-logo-img" />
    </div>
  );
}
