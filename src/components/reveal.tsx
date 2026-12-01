"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Motion = "once-rise" | "once-lift" | "bar-grow";

/**
 * Plays a CSS entrance once, then removes the class. Pages that Next.js hides
 * and restores (React Activity) would otherwise replay CSS animations.
 * With `whenVisible`, the animation waits (paused on its first frame) until
 * the element scrolls into view.
 */
export function Reveal({
  as: Tag = "div",
  motion = "once-lift",
  delay = 0,
  whenVisible = false,
  className = "",
  style,
  children,
}: {
  as?: "div" | "span" | "li" | "section" | "dd";
  motion?: Motion;
  delay?: number;
  whenVisible?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<"wait" | "play" | "done">(whenVisible ? "wait" : "play");

  useEffect(() => {
    if (phase !== "wait" || !ref.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPhase("play");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [phase]);

  const cls =
    phase === "done" ? className : `${className} ${motion} ${phase === "wait" ? "[animation-play-state:paused]" : ""}`;

  const Element = Tag as "div";
  return (
    <Element
      ref={ref as React.Ref<HTMLDivElement>}
      className={cls}
      style={{ ...style, ["--d" as string]: `${delay}ms` }}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setPhase("done");
      }}
    >
      {children}
    </Element>
  );
}
