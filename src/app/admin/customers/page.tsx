import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { adminNow, loadCustomers } from "@/components/admin/data";
import { EmptyState, Icon, PageHeader, Skeleton, btn, input } from "@/components/admin/ui";
import { BlockButton } from "@/components/admin/customer-actions";
import { ago, money } from "@/components/admin/format";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Customers searchParams={searchParams} />
    </Suspense>
  );
}

async function Customers({ searchParams }: { searchParams: PageProps<"/admin/customers">["searchParams"] }) {
  const ctx = await requireAdmin("/admin/customers");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const { now } = adminNow(ctx);
  const list = await loadCustomers(ctx, q);
  const repeat = list.filter((c) => c.orders > 1).length;

  return (
    <>
      <PageHeader
        title="Customers"
        crumbs={[{ label: "Sales" }]}
        lead={`${list.length} ${q ? "matching " : ""}accounts, sorted by total spend. ${repeat} of them (${Math.round((repeat / Math.max(1, list.length)) * 100)}%) have ordered more than once. Guest checkouts aren't listed.`}
      />
      <form method="get" action="/admin/customers" role="search" className="flex flex-wrap gap-2">
        <label htmlFor="cust-q" className="sr-only">
          Search customers
        </label>
        <div className="relative min-w-0 flex-1 basis-64">
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink/45" />
          <input id="cust-q" name="q" type="search" defaultValue={q} placeholder="Name or email" className={`${input} pl-11`} />
        </div>
        <button type="submit" className={btn.primary}>
          Search
        </button>
      </form>

      <p className="mt-5 text-sm text-ink/65" aria-live="polite">
        {list.length} {list.length === 1 ? "customer" : "customers"}
      </p>

      {list.length === 0 ? (
        <EmptyState
          title={q ? "No customers match" : "No customers yet"}
          body={q ? "Check the spelling, or search by email instead." : "People appear here when they create an account or order while signed in."}
          action={q ? { href: "/admin/customers", label: "Clear search" } : undefined}
        />
      ) : null}
      <div className={`mt-2 overflow-hidden rounded-[24px] bg-white md:block ${list.length ? "hidden" : "!hidden"}`}>
        <table className="w-full text-left text-[15px]">
          <thead className="border-b border-line text-sm text-ink/60">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">Customer</th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">Orders</th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">Total spend</th>
              <th scope="col" className="px-3 py-3 font-semibold">Last order</th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0">
                <td className="px-5 py-3">
                  <span className="flex items-center gap-2 font-semibold">
                    {c.name}
                    {c.blocked ? <span className="rounded-full bg-alert-ink px-2 py-0.5 text-xs font-bold text-white">Blocked</span> : null}
                  </span>
                  <span className="block text-sm text-ink/55">
                    {c.email}
                    {c.place ? ` · ${c.place}` : null}
                  </span>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{c.orders}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums">{money(c.spend)}</td>
                <td className="px-3 py-3">
                  {c.lastOrderAt ? (
                    <>
                      {c.lastOrderNumber ? (
                        <Link href={`/admin/orders/${c.lastOrderNumber}`} className="rounded font-semibold text-brand underline-offset-4 hover:underline">
                          {c.lastOrderNumber}
                        </Link>
                      ) : null}
                      <span className="block text-sm text-ink/55">{ago(c.lastOrderAt, now)}</span>
                    </>
                  ) : (
                    <span className="text-ink/55">No orders yet</span>
                  )}
                </td>
                <td className="px-5 py-3 text-right">
                  <Link href={`/admin/orders?q=${encodeURIComponent(c.email)}`} className={`${btn.small} mr-2`}>
                    Orders
                  </Link>
                  <BlockButton id={c.id} name={c.name} blocked={c.blocked} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-2 space-y-3 md:hidden">
        {list.map((c) => (
          <li key={c.id} className="rounded-[20px] bg-white p-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-semibold">{c.name}</span>
              <span className="font-semibold tabular-nums">{money(c.spend)}</span>
            </div>
            <p className="truncate text-sm text-ink/60">{c.email}</p>
            <p className="mt-1 text-sm text-ink/70">
              {c.orders} {c.orders === 1 ? "order" : "orders"}
              {c.lastOrderAt ? ` · last ${ago(c.lastOrderAt, now)}` : ""}
              {c.blocked ? <span className="ml-2 rounded-full bg-alert-ink px-2 py-0.5 text-xs font-bold text-white">Blocked</span> : null}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/admin/orders?q=${encodeURIComponent(c.email)}`} className={btn.small}>
                Orders
              </Link>
              <BlockButton id={c.id} name={c.name} blocked={c.blocked} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
