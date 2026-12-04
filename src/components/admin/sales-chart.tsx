import type { DayPoint } from "./metrics";
import { fmt, money, moneyShort } from "./format";

/**
 * Daily revenue bars (inline SVG, no chart library). Bars stretch with the
 * container; labels are HTML so they stay readable at any width. Today's bar
 * is drawn lighter because the day isn't over.
 */
export function SalesChart({ points }: { points: DayPoint[] }) {
  const full = points.filter((p) => !p.partial);
  const avg = full.length ? full.reduce((s, p) => s + p.revenue, 0) / full.length : 0;
  const maxRaw = Math.max(...points.map((p) => p.revenue), avg, 1);
  const step = niceStep(maxRaw / 3);
  const max = Math.ceil(maxRaw / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const W = points.length * 10;
  const H = 100;
  const y = (v: number) => H - (v / max) * H;
  const best = full.reduce((b, p) => (p.revenue > b.revenue ? p : b), full[0] ?? points[0]);

  return (
    <figure>
      <figcaption className="mb-3 text-sm text-ink/70">
        Average day: <strong className="text-ink">{money(Math.round(avg))}</strong>. Best day: <strong className="text-ink">{fmt.day(best.day)}</strong> (
        {moneyShort(best.revenue)}, {best.orders} orders). Today is shown lighter until the day ends.
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div className="relative h-48 w-12 text-right text-xs tabular-nums text-ink/55" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(y(t) / H) * 100}%` }}>
              {moneyShort(t)}
            </span>
          ))}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-48 w-full overflow-visible"
          role="img"
          aria-label="Revenue per day, last 14 days. The table below has the numbers."
        >
          <defs>
            <pattern id="today-hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="2" height="2" fill="var(--color-accent-soft)" />
              <rect width="0.8" height="2" fill="var(--color-accent)" />
            </pattern>
          </defs>
          {ticks.map((t) => (
            <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {points.map((p, i) => (
            <rect
              key={p.day}
              x={i * 10 + 1.5}
              width="7"
              y={y(p.revenue)}
              height={Math.max(0, H - y(p.revenue))}
              rx="1.2"
              fill={p.partial ? "url(#today-hatch)" : p.day === best.day ? "var(--color-brand)" : "var(--color-brand-soft)"}
            >
              <title>{`${fmt.day(p.day)}: ${money(p.revenue)} from ${p.orders} orders${p.partial ? " (so far)" : ""}`}</title>
            </rect>
          ))}
          <line x1="0" x2={W} y1={y(avg)} y2={y(avg)} stroke="var(--color-ink)" strokeWidth="1.5" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        </svg>
        <span />
        <div
          className="mt-2 grid text-center text-[11px] leading-tight text-ink/60 sm:text-xs"
          style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
          aria-hidden
        >
          {points.map((p, i) => (
            <span key={p.day} className={`${i % 2 === 1 && !p.partial ? "invisible sm:visible" : ""} ${p.partial ? "font-bold text-ink" : ""}`}>
              {p.partial ? "Today" : fmt.day(p.day).split(" ")[0].slice(0, 2)}
              <span className="block">{p.partial ? "" : fmt.day(p.day).split(" ")[1]}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/65" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-brand" /> Best day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-brand-soft" /> Other days
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-4 border-t-2 border-dashed border-ink" /> 14-day average
        </span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer rounded-full font-semibold text-ink/70 hover:text-ink">Show the numbers</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[280px] text-left text-sm">
            <thead>
              <tr className="text-ink/60">
                <th className="py-1 font-semibold">Day</th>
                <th className="py-1 text-right font-semibold">Orders</th>
                <th className="py-1 text-right font-semibold">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.day} className="border-t border-line">
                  <td className="py-1">{p.partial ? "Today (so far)" : fmt.day(p.day)}</td>
                  <td className="py-1 text-right tabular-nums">{p.orders}</td>
                  <td className="py-1 text-right tabular-nums">{money(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function niceStep(raw: number) {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}
