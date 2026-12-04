"use client";

import { useEffect, useState } from "react";
import { useSite } from "./site-context";
import { COLOR_MODE_KEY as KEY } from "./theme-style";

/** Sun/moon button in the header. Hidden when the owner switches dark mode off. */
export function ColorModeToggle({ className = "" }: { className?: string }) {
  const site = useSite();
  const [dark, setDark] = useState(false);
  // The pre-paint script already applied the saved choice; read it once after hydration.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off sync with the DOM
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  if (!site.theme.allowDarkMode) return null;

  const flip = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem(KEY, next ? "dark" : "light");
    } catch {}
  };

  return (
    <button type="button" onClick={flip} className={className} aria-pressed={dark} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}>
      {dark ? (
        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
          <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}
