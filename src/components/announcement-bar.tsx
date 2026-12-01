"use client";

import { useEffect, useState } from "react";
import { useSite } from "./site-context";

/**
 * Thin bar above the header (text, colours and speed set in /admin →
 * Appearance → Announcement bar). One message at a time; pauses on hover or
 * focus, and stays still for people who prefer reduced motion.
 */
export function AnnouncementBar() {
  const { announcement } = useSite();
  const messages = announcement.messages.filter((m) => m.trim());
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || messages.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % messages.length), Math.max(2, announcement.intervalSeconds) * 1000);
    return () => clearInterval(id);
  }, [paused, messages.length, announcement.intervalSeconds]);

  if (!announcement.enabled || messages.length === 0) return null;

  return (
    <div
      className="relative flex h-9 items-center justify-center overflow-hidden bg-[var(--ann-bg)] px-4 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--ann-fg)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      role="region"
      aria-label="Store announcements"
    >
      <p key={i % messages.length} className="ann-msg truncate">
        {messages[i % messages.length]}
      </p>
    </div>
  );
}
