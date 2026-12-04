/**
 * Report charts: inline SVG, no chart library. Server-safe.
 * Every chart has a text fallback (numbers listed next to or under it).
 */
import { fmt, money, moneyShort } from "./format";

const short = (day: string) => fmt.day(`${day}T12:00:00Z`);

/** Revenue per day (bars) with the previous period as a dashed line, day-aligned. */
export function SalesOverTime({ cur, prev }: { cur: { day: string; orders: number; revenue: number }[]; prev: { day: string; revenue: number }[] }) {
  const n = Math.max(cur.length, 1);
  const max = Math.max(1, ...cur.map((d) => d.revenue), ...prev.map((d) => d.revenue));
  const W = n * 10;
  const H = 100;
  const y = (v: number) => H - (v / max) * H * 0.95;
  const line = prev
    .slice(0, n)
    .map((d, i) => `${i === 0 ? "M" : "L"}${i * 10 + 5},${y(d.revenue).toFixed(2)}`)
    .join(" ");
  const every = Math.ceil(n / 10);
  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-48 w-full"
        role="img"
        aria-label="Revenue per day. The table below has the numbers."
      >
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1="0" x2={W} y1={y(max * f)} y2={y(max * f)} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
        ))}
        {cur.map((d, i) => (
          <rect key={d.day} x={i * 10 + 1.5} width="7" y={y(d.revenue)} height={H - y(d.revenue)} rx="1.2" fill="var(--color-brand)">
            <title>{`${short(d.day)}: ${money(d.revenue)}, ${d.orders} orders`}</title>
          </rect>
        ))}
        {line ? <path d={line} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" /> : null}
      </svg>
      <div className="mt-1 flex justify-between text-xs text-ink/55" aria-hidden>
        {cur
          .filter((_, i) => i % every === 0)
          .map((d) => (
            <span key={d.day}>{short(d.day)}</span>
          ))}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/65">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-brand" aria-hidden /> This period, top: {moneyShort(max)}
        </span>
        {prev.length ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-4 border-t-2 border-dashed border-accent" aria-hidden /> Previous period, same day
          </span>
        ) : null}
      </figcaption>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer rounded-full font-semibold text-ink/70 hover:text-ink">Show the numbers</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-ink/60">
              <tr>
                <th className="py-1 font-semibold">Day</th>
                <th className="py-1 text-right font-semibold">Orders</th>
                <th className="py-1 text-right font-semibold">Revenue</th>
                {prev.length ? <th className="py-1 text-right font-semibold">Previous</th> : null}
              </tr>
            </thead>
            <tbody>
              {cur.map((d, i) => (
                <tr key={d.day} className="border-t border-line">
                  <td className="py-1">{short(d.day)}</td>
                  <td className="py-1 text-right tabular-nums">{d.orders}</td>
                  <td className="py-1 text-right tabular-nums">{money(d.revenue)}</td>
                  {prev.length ? <td className="py-1 text-right tabular-nums text-ink/60">{prev[i] ? money(prev[i].revenue) : "—"}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Horizontal bars: one row per item, value written beside the bar. */
export function BarList({
  items,
  empty = "Nothing in this period.",
}: {
  items: { key: string; label: string; value: number; note?: string }[];
  empty?: string;
}) {
  if (!items.length) return <p className="text-ink/65">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.key}>
          <div className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="min-w-0 truncate font-medium">{i.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{money(i.value)}</span>
          </div>
          <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="mt-1 h-2 w-full" aria-hidden>
            <rect width="100" height="6" rx="3" fill="var(--color-surface)" />
            <rect width={Math.max(1.5, (i.value / max) * 100)} height="6" rx="3" fill="var(--color-brand)" />
          </svg>
          {i.note ? <p className="mt-0.5 text-xs text-ink/55">{i.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** Two-part bar (e.g. repeat vs new revenue). */
export function SplitBar({ a, b }: { a: { label: string; value: number; sub: string }; b: { label: string; value: number; sub: string } }) {
  const total = Math.max(1, a.value + b.value);
  const wa = (a.value / total) * 100;
  return (
    <div>
      <svg
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
        className="h-5 w-full overflow-hidden rounded-full"
        role="img"
        aria-label={`${a.label} ${Math.round(wa)}%, ${b.label} ${100 - Math.round(wa)}%`}
      >
        <rect width="100" height="10" fill="var(--color-lilac)" />
        <rect width={wa} height="10" fill="var(--color-brand)" />
      </svg>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <dt className="flex items-center gap-1.5 text-sm text-ink/65">
            <span className="h-3 w-3 rounded-sm bg-brand" aria-hidden />
            {a.label}
          </dt>
          <dd className="font-display text-xl font-bold tabular-nums">{money(a.value)}</dd>
          <dd className="text-sm text-ink/60">{a.sub}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-sm text-ink/65">
            <span className="h-3 w-3 rounded-sm bg-lilac" aria-hidden />
            {b.label}
          </dt>
          <dd className="font-display text-xl font-bold tabular-nums">{money(b.value)}</dd>
          <dd className="text-sm text-ink/60">{b.sub}</dd>
        </div>
      </dl>
    </div>
  );
}
