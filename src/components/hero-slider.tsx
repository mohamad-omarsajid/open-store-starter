"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
import type { HeroSlide } from "@/config/site";

/**
 * Full-width photo slider (slides set in /admin → Appearance → Home page).
 * Slides cross-fade (CSS .slide in globals.css); auto-advance pauses on hover,
 * on keyboard focus, with the pause button, and never starts for people who
 * prefer reduced motion (WCAG 2.2.2).
 *
 * A slide can also have a looping video (muted). Only the slide on screen
 * loads and plays its video; the photo shows first and stays for people who
 * prefer reduced motion or have data saver on. The pause button stops it too.
 */
function HeroVideo({ src, playing, focus, focusPhone }: { src: string; playing: boolean; focus: string; focusPhone: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) v.play().catch(() => {});
    else v.pause();
  }, [playing]);
  return (
    <video
      ref={ref}
      src={src}
      muted
      loop
      playsInline
      autoPlay={playing}
      preload="auto"
      aria-hidden
      tabIndex={-1}
      onPlaying={() => setReady(true)}
      style={{ ["--fd" as string]: focus, ["--fp" as string]: focusPhone }}
      className={`absolute inset-0 h-full w-full object-cover [object-position:var(--fp)] sm:[object-position:var(--fd)] transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
    />
  );
}

export function HeroSlider({ slides, autoplay = true, intervalSeconds = 6 }: { slides: HeroSlide[]; autoplay?: boolean; intervalSeconds?: number }) {
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(true);
  // Phones on data saver get the photo, not the video.
  // (Server render and first paint assume data saver, so the photo always comes first.)
  const saveData = useSyncExternalStore(
    noSubscribe,
    () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData),
    () => true,
  );
  // Only the first slide's photo loads with the page. A moment later the next one loads in the
  // background; after that, each move loads the slide after it. Slides already shown stay loaded.
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(() => new Set([0]));
  const load = useCallback((...ks: number[]) => setLoaded((prev) => (ks.every((k) => prev.has(k)) ? prev : new Set([...prev, ...ks]))), []);
  useEffect(() => {
    const t = setTimeout(() => load(1), 2500);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Scrolled out of view: no autoplay and no video decoding.
  const root = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const n = slides.length;
  const go = useCallback(
    (k: number) => {
      const next = ((k % n) + n) % n;
      load(next, (next + 1) % n);
      setI(next);
    },
    [n, load],
  );
  const auto = autoplay && n > 1 && !still;

  useEffect(() => {
    if (!auto || paused || hover || !onScreen) return;
    const id = setTimeout(() => go(i + 1), Math.max(3, intervalSeconds) * 1000);
    return () => clearTimeout(id);
  }, [i, auto, paused, hover, onScreen, go, intervalSeconds]);

  if (n === 0) return null;
  const cur = slides[Math.min(i, n - 1)];
  const dark = cur.textColor === "dark";
  const motion = !still && !saveData;
  const anyVideo = motion && slides.some((sl) => sl.video);

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label="Featured"
      className="relative mx-auto mt-[var(--sec-gap-m,0px)] h-[var(--sec-h-m,clamp(360px,52svh,600px))] max-w-[var(--sec-w,none)] overflow-hidden bg-panel sm:mt-[var(--sec-gap,0px)] sm:h-[var(--sec-h,clamp(360px,52svh,600px))]"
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
            {!loaded.has(k) && k !== i ? null : sl.imagePhone ? (
              <>
                <Image
                  src={sl.imagePhone}
                  alt={sl.alt}
                  fill
                  // Lazy + high fetch priority: only the one actually shown (phone or desktop) downloads.
                  fetchPriority={k === 0 ? "high" : undefined}
                  sizes="100vw"
                  quality={62}
                  className="object-cover sm:hidden"
                  style={{ objectPosition: sl.focusPhone }}
                />
                <Image
                  src={sl.image}
                  alt={sl.alt}
                  fill
                  fetchPriority={k === 0 ? "high" : undefined}
                  sizes="100vw"
                  quality={62}
                  className="hidden object-cover sm:block"
                  style={{ objectPosition: sl.focus }}
                />
              </>
            ) : (
              <Image
                src={sl.image}
                alt={sl.alt}
                fill
                preload={k === 0}
                sizes="100vw"
                quality={62}
                className="object-cover [object-position:var(--fp)] sm:[object-position:var(--fd)]"
                style={{ ["--fd" as string]: sl.focus, ["--fp" as string]: sl.focusPhone }}
              />
            )}
            {k === i && motion && sl.video ? (
              <HeroVideo key={sl.video} src={sl.video} playing={!paused && onScreen} focus={sl.focus} focusPhone={sl.focusPhone} />
            ) : null}
            {sl.title || sl.subtitle || sl.ctaLabel ? (
              <div
                className={`absolute inset-x-0 bottom-0 px-5 pb-16 pt-20 sm:px-10 sm:pb-14 ${
                  light
                    ? "bg-[linear-gradient(to_top,rgb(0_0_0/0.5),rgb(0_0_0/0.2)_55%,rgb(0_0_0/0))] photo-text text-white"
                    : "bg-[linear-gradient(to_top,rgb(255_255_255/0.6),rgb(255_255_255/0))] photo-text text-ink"
                }`}
              >
                <div className="slide-copy mx-auto max-w-[1440px]">
                  {sl.title ? (
                    <h2 className="font-display text-[clamp(2.1rem,4.6vw,4.25rem)] font-semibold leading-[0.95] tracking-[-0.03em]">{sl.title}</h2>
                  ) : null}
                  {sl.subtitle ? <p className="mt-3 text-[15px] sm:text-base">{sl.subtitle}</p> : null}
                  {sl.ctaLabel && sl.ctaHref ? (
                    <Link
                      href={sl.ctaHref}
                      tabIndex={k === i ? 0 : -1}
                      className={`r-ui mt-5 inline-flex h-12 items-center px-7 text-[13px] font-semibold uppercase tracking-[0.12em] transition-colors ${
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

      {n > 1 || anyVideo ? (
        <div
          className={`absolute bottom-4 right-3 z-10 flex items-center gap-1 sm:bottom-5 sm:right-10 sm:gap-2 photo-text ${dark ? "text-ink" : "on-dark text-white"}`}
        >
          {n > 1 ? (
            <>
              <button
                type="button"
                onClick={() => go(i - 1)}
                className="grid h-10 w-10 place-items-center transition-transform duration-200 hover:scale-110"
                aria-label="Previous slide"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
                  <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                </svg>
              </button>
              <div className="flex items-center gap-2">
                {slides.map((sl, k) => (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => go(k)}
                    aria-label={`Go to slide ${k + 1}`}
                    aria-current={k === i}
                    className="grid h-6 w-6 place-items-center"
                  >
                    <span
                      className={`block h-[2px] bg-current transition-[width,opacity,transform] duration-500 ${k === i ? "w-6 scale-y-150" : "w-3 opacity-40"}`}
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => go(i + 1)}
                className="grid h-10 w-10 place-items-center transition-transform duration-200 hover:scale-110"
                aria-label="Next slide"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
                  <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                </svg>
              </button>
            </>
          ) : null}
          {auto || anyVideo ? (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="grid h-10 w-10 place-items-center transition-transform duration-200 hover:scale-110"
              aria-label={paused ? "Play" : "Pause"}
            >
              {paused ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                  <path d="M8 5l11 7-11 7z" fill="currentColor" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                  <path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" />
                </svg>
              )}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
