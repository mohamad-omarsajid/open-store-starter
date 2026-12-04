export function Stars({ rating, className = "h-3.5" }: { rating: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, (rating / 5) * 100));
  const row = (fill: string) => (
    <svg viewBox="0 0 100 20" className={`${className} w-auto`} aria-hidden preserveAspectRatio="xMinYMid meet">
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          transform={`translate(${i * 20} 0)`}
          d="M10 1.5l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.4 4.9 17.2 6 11.5 1.7 7.5l5.8-.7z"
          className={fill}
        />
      ))}
    </svg>
  );
  return (
    <span className="relative inline-flex" aria-hidden>
      {row("fill-ink/20")}
      <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${pct}%` }}>
        {row("fill-ink")}
      </span>
    </span>
  );
}
