import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { adminNow, loadReport } from "@/components/admin/data";
import { PageHeader, Panel, Skeleton, btn, input } from "@/components/admin/ui";
import { BarList, SalesOverTime, SplitBar } from "@/components/admin/report-charts";
import { ExportCsv } from "@/components/admin/report-export";
import { csvRows, explain, paymentMethodLabel, type ReportData, type ReportKind } from "@/components/admin/reports-data";
import { fmt, money } from "@/components/admin/format";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = { title: "Reports" };

const DAY = 86_400_000;
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);

export default function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAdmin("/admin/reports");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const { now, todayStart } = adminNow(ctx);

  // Range: whole days from `from` to the end of `to` (or now, for today). Default: last 7 days.
  const valid = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
  const toDay = valid(sp.to) ? Date.parse(`${sp.to}T00:00:00Z`) : todayStart;
  let fromDay = valid(sp.from) ? Date.parse(`${sp.from}T00:00:00Z`) : todayStart - 6 * DAY;
  let note: string | null = null;
  if (fromDay > toDay) {
    fromDay = toDay;
    note = "The start date was after the end date, so the report shows one day.";
  }
  if (toDay - fromDay > 365 * DAY) {
    fromDay = toDay - 365 * DAY;
    note = "Reports cover at most a year; the start date was moved.";
  }
  const to = Math.min(toDay + DAY, now);
  const from = Math.min(fromDay, to - 1);
  // The form sends f=1 with it, so an unticked box means "off"; links use compare=0.
  const compare = sp.f === "1" ? sp.compare === "1" : sp.compare !== "0";
  const r = await loadReport(ctx, { from, to, compare });
  const x = explain(r);
  const fromIso = new Date(from).toISOString();
  const toIso = new Date(to).toISOString();

  const preset = (days: number) => `/admin/reports?from=${ymd(todayStart - (days - 1) * DAY)}&to=${ymd(todayStart)}${compare ? "" : "&compare=0"}`;
  const exportBtn = (kind: ReportKind, label: string) => <ExportCsv kind={kind} label={label} from={fromIso} to={toIso} rows={csvRows(r, kind)} />;

  return (
    <>
      <PageHeader
        title="Reports"
        crumbs={[{ label: "Overview" }]}
        lead={`${fmt.date(from)} to ${fmt.date(to - 1)}${compare ? `, compared with the ${Math.round((to - from) / DAY)} days before` : ""}.${
          ctx.mode === "preview" ? " Sample data covers the last 15 days only." : ""
        }`}
      />

      <form method="get" action="/admin/reports" className="rounded-[24px] bg-white p-4 sm:p-5" aria-label="Date range">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="r-from" className="mb-1 block text-sm font-semibold">
              From
            </label>
            <input id="r-from" name="from" type="date" defaultValue={ymd(from)} max={ymd(todayStart)} className={input.replace("w-full", "w-auto")} />
          </div>
          <div>
            <label htmlFor="r-to" className="mb-1 block text-sm font-semibold">
              To
            </label>
            <input id="r-to" name="to" type="date" defaultValue={ymd(to - 1)} max={ymd(todayStart)} className={input.replace("w-full", "w-auto")} />
          </div>
          <label className="flex min-h-11 items-center gap-2 text-[15px] font-medium">
            <input type="checkbox" name="compare" value="1" defaultChecked={compare} className="h-5 w-5 accent-brand" />
            Compare with the previous period
          </label>
          <input type="hidden" name="f" value="1" />
          <button type="submit" className={btn.primary}>
            Show
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="self-center font-semibold text-ink/60">Quick:</span>
          {[
            [7, "Last 7 days"],
            [14, "Last 14 days"],
            [30, "Last 30 days"],
            [90, "Last 90 days"],
          ].map(([d, l]) => (
            <Link key={d} href={preset(d as number)} className="inline-flex min-h-9 items-center rounded-full bg-surface px-3 font-semibold hover:bg-brand-soft">
              {l}
            </Link>
          ))}
        </div>
        {note ? <p className="mt-3 text-sm font-semibold text-alert-ink">{note}</p> : null}
      </form>

      <h2 className="sr-only">Totals</h2>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Revenue" v={r.totals.revenue} p={r.previousTotals?.revenue} show={money} />
        <Stat label="Orders" v={r.totals.orders} p={r.previousTotals?.orders} show={String} />
        <Stat label="Average order" v={r.totals.aov} p={r.previousTotals?.aov} show={money} />
        <Stat label="Conversion" v={r.totals.conversion} p={r.previousTotals?.conversion} show={(n) => `${n.toFixed(2)}%`} />
        <Stat label="Customers" v={r.totals.customers} p={r.previousTotals?.customers} show={String} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Sales over time" id="sales" explain={x.sales} action={exportBtn("sales", "sales over time")} wide>
          <SalesOverTime cur={r.salesOverTime} prev={r.previousSalesOverTime} />
        </Section>
        <Section title="Top products" id="products" explain={x.products} action={exportBtn("products", "top products")}>
          <BarList items={r.topProducts.map((p) => ({ key: p.product_id, label: p.name, value: p.revenue, note: `${p.units} sold` }))} />
        </Section>
        <Section title="Top categories" id="categories" explain={x.categories} action={exportBtn("categories", "top categories")}>
          <BarList items={r.topCategories.map((c) => ({ key: c.category_id ?? c.label, label: c.label, value: c.revenue, note: `${c.units} sold` }))} />
        </Section>
        <Section title="Revenue by payment method" id="payments" explain={x.payments} action={exportBtn("payments", "revenue by payment method")}>
          <BarList items={r.revenueByPaymentMethod.map((m) => ({ key: m.method, label: paymentMethodLabel(m.method), value: m.revenue, note: `${m.orders} orders` }))} />
        </Section>
        <Section title="Repeat vs new customers" id="customers" explain={x.customers} action={exportBtn("customers", "repeat vs new customers")}>
          <SplitBar
            a={{ label: "Returning buyers", value: r.repeatVsNew.repeat_revenue, sub: `${r.repeatVsNew.repeat_customers} people` }}
            b={{ label: "New buyers", value: r.repeatVsNew.new_revenue, sub: `${r.repeatVsNew.new_customers} people` }}
          />
        </Section>
        <Section title="Coupon impact" id="coupons" explain={x.coupons} action={exportBtn("coupons", "coupon impact")}>
          <CouponTable r={r} />
        </Section>
        <Section title="Abandoned carts" id="abandoned" explain={x.abandoned}>
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-sm text-ink/60">Carts left</dt>
              <dd className="font-display text-3xl font-extrabold tabular-nums">{r.abandonedCarts.carts}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink/60">Worth</dt>
              <dd className="font-display text-3xl font-extrabold tabular-nums">{money(r.abandonedCarts.value)}</dd>
            </div>
          </dl>
          <div className="mt-4">
            <SplitBar
              a={{ label: "Signed-in shoppers", value: r.abandonedCarts.signedInValue, sub: `${r.abandonedCarts.signedInCarts} carts` }}
              b={{ label: "Guests", value: r.abandonedCarts.guestValue, sub: `${r.abandonedCarts.guestCarts} carts` }}
            />
          </div>
        </Section>
      </div>
    </>
  );
}

function Stat({ label, v, p, show }: { label: string; v: number; p: number | undefined; show: (n: number) => string }) {
  const change = p === undefined || p === 0 ? null : Math.round(((v - p) / p) * 100);
  return (
    <div className="rounded-[20px] bg-white p-4">
      <p className="text-sm font-semibold text-ink/65">{label}</p>
      <p className="font-display text-2xl font-extrabold tabular-nums tracking-[-0.03em]">{show(v)}</p>
      {p !== undefined ? (
        <p className="text-sm text-ink/60">
          {change === null ? "nothing to compare" : change === 0 ? "same as before" : <span className={change > 0 ? "font-semibold text-ok" : "font-semibold text-alert-ink"}>{`${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`}</span>}{" "}
          <span className="sr-only">compared with </span>
          {change !== null ? `vs ${show(p)}` : null}
        </p>
      ) : null}
    </div>
  );
}

function Section({ title, id, explain, action, wide, children }: { title: string; id: string; explain: string; action?: React.ReactNode; wide?: boolean; children: React.ReactNode }) {
  return (
    <Panel title={title} id={id} action={action} className={`min-w-0 ${wide ? "xl:col-span-2" : ""}`}>
      <p className="-mt-2 mb-4 text-[15px] text-ink/80">{explain}</p>
      {children}
    </Panel>
  );
}

function CouponTable({ r }: { r: ReportData }) {
  const c = r.couponImpact.coupons;
  if (!c.length) return <p className="text-ink/65">No coupons used in this period.</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {c.map((x) => (
          <li key={x.code} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
            <span className="font-mono font-bold">{x.code}</span>
            <span className="text-sm text-ink/70">
              {x.orders} orders · {money(x.discount)} off · avg {money(x.aov)}
            </span>
            <span className="w-full text-right font-semibold tabular-nums sm:w-auto">{money(x.revenue)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-ink/60">Orders without a coupon average {money(r.couponImpact.aovWithoutCoupon)}.</p>
    </>
  );
}

