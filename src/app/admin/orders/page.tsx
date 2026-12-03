import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { statusLabels, type OrderStatus } from "@/server/orders/service";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { adminNow, loadNeedsActionCount, loadOrders } from "@/components/admin/data";
import { Icon, PageHeader, PaymentBadge, Skeleton, StatusBadge, btn, input, paymentLabels, providerLabel, providerLabels } from "@/components/admin/ui";
import { ago, fmt, itemsLabel, money } from "@/components/admin/format";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Orders" };

const statuses: OrderStatus[] = ["placed", "confirmed", "packed", "shipped", "delivered", "cancelled", "refunded"];
const payments = ["failed", "unpaid", "paid", "refunded"] as const;
const providers = ["stripe", "paypal", "jazzcash", "cod"] as const;
const NEEDS_ACTION: OrderStatus[] = ["placed", "confirmed", "packed"];

/** status = one or more statuses (comma list in the URL), as the backend list accepts. */
type Filters = { status: OrderStatus[]; paymentStatus?: string; provider?: string; q?: string };

function href(f: Filters) {
  const p = new URLSearchParams();
  // No status in the URL means the default "needs action" view, so "All" is explicit.
  p.set("status", f.status.length ? f.status.join(",") : "all");
  if (f.paymentStatus) p.set("paymentStatus", f.paymentStatus);
  if (f.provider) p.set("provider", f.provider);
  if (f.q) p.set("q", f.q);
  const s = p.toString().replace(/%2C/g, ",");
  return `/admin/orders${s ? `?${s}` : ""}`;
}

export default function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: PageProps<"/admin/orders">["searchParams"] }) {
  const ctx = await requireAdmin("/admin/orders");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  const pay = one(sp.paymentStatus) ?? one(sp.payment); // "payment" = older links
  const prov = one(sp.provider);
  const f: Filters = {
    // Default view: orders that still need something from you.
    status: [...new Set((one(sp.status) ?? (Object.keys(sp).length ? "" : NEEDS_ACTION.join(","))).split(",").map((x) => x.trim()))].filter((x): x is OrderStatus => statuses.includes(x as OrderStatus)),
    paymentStatus: payments.includes(pay as (typeof payments)[number]) ? pay : undefined,
    provider: providers.includes(prov as (typeof providers)[number]) ? prov : undefined,
    q: one(sp.q)?.slice(0, 100),
  };
  const { now } = adminNow(ctx);
  const [{ list, total, counts, base }, needs] = await Promise.all([loadOrders(ctx, f), loadNeedsActionCount(ctx)]);
  const isNeeds = f.status.length === NEEDS_ACTION.length && NEEDS_ACTION.every((x) => f.status.includes(x)) && !f.paymentStatus && !f.provider && !f.q;
  const filtered = Boolean(f.status.length || f.paymentStatus || f.provider || f.q);
  /** An off chip selects just that status; an on chip is removed from the selection. */
  const toggle = (st: OrderStatus) => (f.status.includes(st) ? f.status.filter((x) => x !== st) : [st]);

  return (
    <>
      <PageHeader
        title="Orders"
        crumbs={[{ label: "Sales" }]}
        lead={needs ? `${needs} ${needs === 1 ? "order needs" : "orders need"} action: confirm, pack or ship. Newest first.` : "Nothing waiting: every order is shipped or finished."}
      />

      <form method="get" action="/admin/orders" role="search" className="flex flex-wrap gap-2">
        {f.status.length ? <input type="hidden" name="status" value={f.status.join(",")} /> : null}
        {f.paymentStatus ? <input type="hidden" name="paymentStatus" value={f.paymentStatus} /> : null}
        {f.provider ? <input type="hidden" name="provider" value={f.provider} /> : null}
        <label htmlFor="order-q" className="sr-only">
          Search orders
        </label>
        <div className="relative min-w-0 flex-1 basis-64">
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink/45" />
          <input id="order-q" name="q" type="search" defaultValue={f.q} placeholder="KSK-10421 or name@example.com" className={`${input} pl-11`} />
        </div>
        <button type="submit" className={btn.primary}>
          Search
        </button>
      </form>

      <nav aria-label="Filter by status" className="rail -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip on={isNeeds} href={href({ ...f, status: NEEDS_ACTION, paymentStatus: undefined, provider: undefined, q: undefined })}>
          Needs action <span className="opacity-60">{needs}</span>
        </Chip>
        <Chip on={!f.status.length} href={href({ ...f, status: [] })}>
          All {base !== null ? <span className="opacity-60">{base}</span> : null}
        </Chip>
        <span aria-hidden className="mx-1 h-7 w-px shrink-0 self-center bg-line" />
        {statuses.map((s) => (
          <Chip key={s} on={f.status.includes(s)} href={href({ ...f, status: toggle(s) })}>
            {statusLabels[s]} {counts ? <span className="opacity-60">{counts[s] ?? 0}</span> : null}
          </Chip>
        ))}
      </nav>
      <nav aria-label="Filter by payment" className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-ink/60">Payment:</span>
        {payments.map((p) => (
          <Link
            key={p}
            href={href({ ...f, paymentStatus: f.paymentStatus === p ? undefined : p })}
            aria-current={f.paymentStatus === p ? "true" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full px-3 font-semibold ${f.paymentStatus === p ? "bg-ink text-white" : "bg-white text-ink/75 hover:text-ink"}`}
          >
            {paymentLabels[p]}
          </Link>
        ))}
        {providers.map((p) => (
          <Link
            key={p}
            href={href({ ...f, provider: f.provider === p ? undefined : p })}
            aria-current={f.provider === p ? "true" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full px-3 font-semibold ${f.provider === p ? "bg-ink text-white" : "bg-white text-ink/75 hover:text-ink"}`}
          >
            {providerLabels[p]}
          </Link>
        ))}
        {filtered && !isNeeds ? (
          <Link href="/admin/orders?status=all" className="ml-1 rounded-full px-2 font-semibold underline underline-offset-4">
            Clear filters
          </Link>
        ) : null}
      </nav>

      <p className="mt-5 text-sm text-ink/65" aria-live="polite">
        {total === 1 ? "1 order" : `${total} orders`}
        {filtered ? " match" : ""}
        {total > list.length ? ` (showing the newest ${list.length})` : ""}
      </p>

      {list.length ? (
        <>
          {/* Wide screens: table */}
          <div className="mt-2 hidden overflow-hidden rounded-[24px] bg-white md:block">
            <table className="w-full text-left text-[15px]">
              <thead className="border-b border-line text-sm text-ink/60">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Order</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Customer</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Placed</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Payment</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {list.map((o) => (
                  <tr key={o.number} className="border-b border-line last:border-0 hover:bg-surface/60">
                    <td className="px-5 py-3">
                      <Link href={`/admin/orders/${o.number}`} className="rounded font-semibold tabular-nums text-brand underline-offset-4 hover:underline">
                        {o.number}
                      </Link>
                      <span className="block text-sm text-ink/55">{itemsLabel(o.itemCount)}</span>
                    </td>
                    <td className="max-w-[16rem] px-3 py-3">
                      <span className="block truncate font-medium">{o.name}</span>
                      <span className="block truncate text-sm text-ink/55">{o.email}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {fmt.dateTime(o.createdAt)}
                      <span className="block text-sm text-ink/55">{ago(o.createdAt, now)}</span>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={o.status} label={statusLabels[o.status]} />
                    </td>
                    <td className="px-3 py-3">
                      <PaymentBadge status={o.paymentStatus} />
                      <span className="block text-sm text-ink/55">{providerLabel(o.paymentProvider)}</span>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{money(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phones: cards */}
          <ul className="mt-2 space-y-3 md:hidden">
            {list.map((o) => (
              <li key={o.number}>
                <Link href={`/admin/orders/${o.number}`} className="block rounded-[20px] bg-white p-4">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold tabular-nums">{o.number}</span>
                    <span className="font-semibold tabular-nums">{money(o.total)}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-ink/70">
                    {o.name} · {itemsLabel(o.itemCount)} · {ago(o.createdAt, now)}
                  </span>
                  <span className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge status={o.status} label={statusLabels[o.status]} />
                    <PaymentBadge status={o.paymentStatus} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="mt-2 rounded-[24px] bg-white px-6 py-10 text-center">
          {isNeeds ? (
            <>
              <p className="font-display text-xl font-bold">You&apos;re all caught up</p>
              <p className="mt-1 text-ink/70">No orders are waiting to be confirmed, packed or shipped. New orders appear here first.</p>
              <Link href="/admin/orders?status=all" className={`${btn.secondary} mt-4`}>
                See all orders
              </Link>
            </>
          ) : (
            <>
              <p className="font-display text-xl font-bold">No orders match</p>
              <p className="mt-1 text-ink/70">Try another search, or clear the filters.</p>
              <Link href="/admin/orders?status=all" className={`${btn.secondary} mt-4`}>
                Clear filters
              </Link>
            </>
          )}
        </div>
      )}
    </>
  );
}

function Chip({ on, href, children }: { on: boolean; href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={on ? "true" : undefined}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border-2 px-4 text-[15px] font-semibold ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/40"}`}
    >
      {children}
    </Link>
  );
}
