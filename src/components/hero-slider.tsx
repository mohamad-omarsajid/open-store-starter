"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { HeroSlide } from "@/config/site";

/**
 * Full-width photo slider (slides set in /admin → Appearance → Home page).
 * Slides cross-fade (CSS .slide in globals.css); auto-advance pauses on hover,
 * on keyboard focus, with the pause button, and never starts for people who
 * prefer reduced motion (WCAG 2.2.2).
 */
export function HeroSlider({ slides, autoplay = true, intervalSeconds = 6 }: { slides: HeroSlide[]; autoplay?: boolean; intervalSeconds?: number }) {
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(true);
  // Only the first slide's photo loads with the page; the rest follow a
  // moment later in the background, so they never compete with the first paint.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWarm(true), 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const n = slides.length;
  const go = useCallback(
    (k: number) => {
      setWarm(true);
      setI(((k % n) + n) % n);
    },
    [n],
  );
  const auto = autoplay && n > 1 && !still;

  useEffect(() => {
    if (!auto || paused || hover) return;
    const id = setTimeout(() => go(i + 1), Math.max(3, intervalSeconds) * 1000);
    return () => clearTimeout(id);
  }, [i, auto, paused, hover, go, intervalSeconds]);

  if (n === 0) return null;
  const cur = slides[Math.min(i, n - 1)];
  const dark = cur.textColor === "dark";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured"
      className="relative h-[calc(100svh-var(--header-h,64px)-36px)] max-h-[860px] min-h-[480px] overflow-hidden bg-panel"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocusCapture={() => setHover(true)}
      onBlurCapture={() => setHover(false)}
    >
      {slides.map((sl, k) => {
        const light = sl.textColor !== "dark";
        return (
          <div
            key={sl.id}
            className="slide absolute inset-0"
            data-active={k === i}
            role="group"
            aria-roledescription="slide"
            aria-label={`${k + 1} of ${n}: ${sl.title || sl.alt}`}
            aria-hidden={k !== i}
          >
            {k !== i && !warm ? null : sl.imagePhone ? (
              <>
                <Image src={sl.imagePhone} alt={sl.alt} fill priority={k === 0} sizes="100vw" quality={62} className="object-cover sm:hidden" style={{ objectPosition: sl.focusPhone }} />
                <Image src={sl.image} alt={sl.alt} fill priority={k === 0} sizes="100vw" quality={62} className="hidden object-cover sm:block" style={{ objectPosition: sl.focus }} />
              </>
            ) : (
              <Image
                src={sl.image}
                alt={sl.alt}
                fill
                priority={k === 0}
                sizes="100vw"
                quality={62}
                className="object-cover [object-position:var(--fp)] sm:[object-position:var(--fd)]"
                style={{ ["--fd" as string]: sl.focus, ["--fp" as string]: sl.focusPhone }}
              />
            )}
            {sl.title || sl.subtitle || sl.ctaLabel ? (
              <div
                className={`absolute inset-x-0 bottom-0 px-5 pb-20 pt-32 sm:px-10 sm:pb-20 ${
                  light ? "bg-[linear-gradient(to_top,rgb(0_0_0/0.5),rgb(0_0_0/0.2)_55%,rgb(0_0_0/0))] text-white" : "bg-[linear-gradient(to_top,rgb(255_255_255/0.6),rgb(255_255_255/0))] text-ink"
                }`}
              >
                <div className="slide-copy mx-auto max-w-[1440px]">
                  {sl.title ? <h2 className="font-display text-[clamp(2.4rem,6vw,5.5rem)] font-semibold leading-[0.95] tracking-[-0.03em]">{sl.title}</h2> : null}
                  {sl.subtitle ? <p className="mt-3 text-[15px] sm:text-base">{sl.subtitle}</p> : null}
                  {sl.ctaLabel && sl.ctaHref ? (
                    <Link
                      href={sl.ctaHref}
                      tabIndex={k === i ? 0 : -1}
                      className={`r-ui mt-6 inline-flex h-12 items-center px-7 text-[13px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                        light ? "bg-white text-ink hover:bg-ink hover:text-white" : "bg-ink text-white hover:bg-white hover:text-ink"
                      }`}
                    >
                      {sl.ctaLabel}
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        );
      })}

      {n > 1 ? (
        <div className={`absolute bottom-4 right-3 z-10 flex items-center gap-1 sm:bottom-5 sm:right-10 sm:gap-2 ${dark ? "text-ink" : "on-dark text-white"}`}>
          <button type="button" onClick={() => go(i - 1)} className="grid h-10 w-10 place-items-center transition-transform duration-200 hover:scale-110" aria-label="Previous slide">
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden><path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
          </button>
          <div className="flex items-center gap-2">
            {slides.map((sl, k) => (
              <button key={sl.id} type="button" onClick={() => go(k)} aria-label={`Go to slide ${k + 1}`} aria-current={k === i} className="grid h-6 w-6 place-items-center">
                <span className={`block h-[2px] bg-current transition-[width,opacity,transform] duration-500 ${k === i ? "w-6 scale-y-150" : "w-3 opacity-40"}`} />
              </button>
            ))}
          </div>
          <button type="button" onClick={() => go(i + 1)} className="grid h-10 w-10 place-items-center transition-transform duration-200 hover:scale-110" aria-label="Next slide">
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden><path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
          </button>
          {auto ? (
            <button type="button" onClick={() => setPaused((p) => !p)} className="grid h-10 w-10 place-items-center transition-transform duration-200 hover:scale-110" aria-label={paused ? "Play slideshow" : "Pause slideshow"}>
              {paused ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><path d="M8 5l11 7-11 7z" fill="currentColor" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /></svg>
              )}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
