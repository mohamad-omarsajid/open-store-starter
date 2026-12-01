import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { statusLabels } from "@/server/orders/service";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { adminNow, loadDashboard } from "@/components/admin/data";
import type { Kpi, Range } from "@/components/admin/metrics";
import { SalesChart } from "@/components/admin/sales-chart";
import { Icon, PageHeader, Panel, PaymentBadge, Skeleton, StatusBadge } from "@/components/admin/ui";
import { a } from "@/components/admin/strings";
import { ago, fmt, itemsLabel, money, pct } from "@/components/admin/format";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const ctx = await requireAdmin("/admin");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const range: Range = sp.range === "7d" ? "7d" : "today";
  const { now } = adminNow(ctx);
  const { kpis, compareLabel, windowLabel, series, alerts, top, recent } = await loadDashboard(ctx, range);

  return (
    <>
      <PageHeader title="Dashboard" lead={ctx.mode === "preview" ? a.sampleAsOf(`${fmt.long(now)}, ${fmt.time(now)}`) : `${fmt.long(now)}, ${fmt.time(now)}`}>
        <nav aria-label="Compare period" className="inline-flex rounded-full bg-white p-1">
          {(
            [
              ["today", "Today"],
              ["7d", ctx.mode === "preview" ? "Last 7 days" : "This week"],
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              href={key === "today" ? "/admin" : "/admin?range=7d"}
              scroll={false}
              aria-current={range === key ? "page" : undefined}
              className={`inline-flex min-h-10 items-center rounded-full px-4 text-[15px] font-semibold ${range === key ? "bg-ink text-white" : "text-ink/70 hover:text-ink"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </PageHeader>

      <h2 className="sr-only">Key numbers</h2>
      <p className="mb-3 text-sm font-semibold text-ink/65">
        {windowLabel} <span className="font-normal">{compareLabel}</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <KpiTile key={`${range}-${k.key}`} k={k} compareLabel={compareLabel} />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Sales, last 14 days" id="sales">
            <SalesChart points={series} />
          </Panel>
          <Panel title="Best sellers, last 7 days" id="top">
            <ol className="divide-y divide-line">
              {top.map((t, i) => (
                <li key={t.productId} className="flex items-center gap-3 py-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface text-sm font-bold">{i + 1}</span>
                  <Link href={`/admin/products/${t.productId}`} className="min-w-0 flex-1 truncate rounded font-semibold hover:underline">
                    {t.name}
                  </Link>
                  <span className="hidden text-sm text-ink/60 sm:inline">{t.units} sold</span>
                  <span className="w-24 text-right font-semibold tabular-nums">{money(t.revenue)}</span>
                </li>
              ))}
            </ol>
            {top.length === 0 ? <p className="text-ink/70">No sales in the last 7 days yet.</p> : null}
            {top[0] ? (
              <p className="mt-3 text-sm text-ink/70">
                {top[0].name} alone brought in {money(top[0].revenue)} ({top[0].units} sold) in the last 7 days. Keep it in stock.
              </p>
            ) : null}
          </Panel>
        </div>

        <Panel title="Needs attention" id="alerts" action={<span className="text-sm text-ink/60">{alerts.length ? `${alerts.length} items` : "All clear"}</span>}>
          {alerts.length ? (
            <ul className="space-y-3">
              {alerts.map((al) => (
                <li key={al.key} className={`rounded-2xl border-l-4 bg-surface p-4 ${al.tone === "alert" ? "border-alert-ink" : al.tone === "warn" ? "border-accent" : "border-brand"}`}>
                  <p className="font-semibold">{al.title}</p>
                  <p className="mt-1 text-sm text-ink/70">{al.body}</p>
                  <Link href={al.href} className="mt-2 inline-flex items-center gap-1 rounded-full text-sm font-bold text-brand underline-offset-4 hover:underline">
                    {al.cta}
                    <Icon name="arrow" className="h-4 w-4" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink/70">Nothing needs you right now: no failed payments, nothing low on stock, every order is moving.</p>
          )}
        </Panel>
      </div>

      <Panel
        title="Latest orders"
        id="recent"
        className="mt-6"
        action={
          <Link href="/admin/orders" className="rounded-full text-sm font-bold text-brand underline-offset-4 hover:underline">
            All orders
          </Link>
        }
      >
        <ul className="divide-y divide-line">
          {recent.map((o) => (
            <li key={o.number}>
              <Link href={`/admin/orders/${o.number}`} className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-xl px-2 py-3 hover:bg-surface md:flex">
                <span className="min-w-0 md:flex md:flex-1 md:gap-4">
                  <span className="block font-semibold tabular-nums md:w-24">{o.number}</span>
                  <span className="block truncate text-sm text-ink/75 md:text-base">
                    {o.name} · {itemsLabel(o.itemCount)}
                  </span>
                </span>
                <span className="text-right font-semibold tabular-nums md:order-last md:w-24">{money(o.total)}</span>
                <span className="col-span-2 flex flex-wrap items-center gap-2">
                  <StatusBadge status={o.status} label={statusLabels[o.status]} />
                  <PaymentBadge status={o.paymentStatus} />
                  <span className="text-sm text-ink/60">{ago(o.createdAt, now)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function KpiTile({ k, compareLabel }: { k: Kpi; compareLabel: string }) {
  const chip =
    k.change === null
      ? { cls: "bg-brand-soft text-brand-deep", text: "New" }
      : k.tone === "flat"
        ? { cls: "bg-line/70 text-ink/75", text: `${k.change >= 0 ? "+" : "−"}${pct(Math.abs(k.change), 0)}` }
        : k.tone === "up"
          ? { cls: "bg-ok-soft text-ok", text: `▲ ${pct(Math.abs(k.change), 0)}` }
          : { cls: "bg-alert/10 text-alert-ink", text: `▼ ${pct(Math.abs(k.change), 0)}` };
  const word = k.change === null ? "" : k.tone === "flat" ? "about the same" : k.tone === "up" ? "up" : "down";
  return (
    <article className="animate-fade flex flex-col rounded-[24px] bg-white p-5">
      <h3 className="text-sm font-semibold text-ink/65">{k.label}</h3>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-[2rem] font-extrabold leading-tight tracking-[-0.03em] tabular-nums">{k.value}</p>
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${chip.cls}`}>
          <span aria-hidden>{chip.text}</span>
          <span className="sr-only">{word ? `${word}, ${chip.text.replace(/[▲▼]\s?/, "")}` : "no earlier figure"}</span>
        </span>
      </div>
      <p className="text-sm text-ink/60">
        {k.previous} {compareLabel}
      </p>
      <p className="mt-3 border-t border-line pt-3 text-[15px] leading-snug text-ink/85">{k.explain}</p>
    </article>
  );
}
