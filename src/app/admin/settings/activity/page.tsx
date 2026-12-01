import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { AUDIT_PAGE, loadAudit, loadSecurityEvents, type AuditRow } from "@/components/admin/data";
import { EmptyState, PageHeader, Skeleton, btn, input } from "@/components/admin/ui";
import { fmt } from "@/components/admin/format";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = { title: "Activity log" };

/** "order.status" → "Order status changed" (falls back to the raw action). */
const actionLabels: Record<string, string> = {
  "order.status": "Order status changed",
  "order.cancel": "Order cancelled",
  "order.refund": "Order refunded",
  "order.tracking": "Tracking added",
  "order.mark_paid": "Cash marked received",
  "product.create": "Product created",
  "product.update": "Product edited",
  "product.status": "Product status changed",
  "product.archive": "Product archived",
  "product.bulk": "Bulk price/stock edit",
  "product.import": "Products imported (CSV)",
  "inventory.adjust": "Stock adjusted",
  "inventory.threshold": "Low-stock level changed",
  "coupon.create": "Coupon created",
  "coupon.update": "Coupon edited",
  "coupon.delete": "Coupon deleted or switched off",
  "customer.block": "Customer blocked/unblocked",
  "settings.update": "Settings changed",
  "payment.update": "Payment method changed",
  "site.update": "Appearance saved",
  "site.reset": "Appearance part reset",
  "2fa.verify": "Two-factor code entered",
  "2fa.enabled": "Two-factor turned on",
  "2fa.disabled": "Two-factor turned off",
  "image.upload": "Image uploaded",
};
const label = (a: string) => actionLabels[a] ?? a.replace(/[._]/g, " ");

const eventLabels: Record<string, string> = {
  login_failed: "Sign-in failed",
  admin_refused: "Refused from the admin",
  "2fa_failed": "Wrong two-factor code",
};

function entityHref(r: AuditRow) {
  if (!r.entityId) return null;
  if (r.entity === "product") return `/admin/products/${r.entityId}`;
  if (r.entity === "order" && /^[A-Z]+-\d+$/.test(r.entityId)) return `/admin/orders/${r.entityId}`;
  return null;
}

function summary(data: unknown) {
  if (!data || typeof data !== "object") return "";
  return Object.entries(data as Record<string, unknown>)
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "object" ? "…" : String(v)}`)
    .join(" · ")
    .slice(0, 160);
}

export default function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Activity searchParams={searchParams} />
    </Suspense>
  );
}

async function Activity({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAdmin("/admin/settings/activity");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  const tab = one(sp.tab) === "signins" ? "signins" : "changes";
  const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const q = { action: one(sp.action)?.slice(0, 60), search: one(sp.q)?.slice(0, 100), from: day(one(sp.from)), to: day(one(sp.to)), page: Math.max(1, Math.min(1000, Number(one(sp.page)) || 1)) };

  const tabs = (
    <nav aria-label="Activity" className="mb-5 inline-flex rounded-full bg-white p-1">
      {(
        [
          ["changes", "Changes", "/admin/settings/activity"],
          ["signins", "Sign-in attempts", "/admin/settings/activity?tab=signins"],
        ] as const
      ).map(([k, l, href]) => (
        <Link key={k} href={href} aria-current={tab === k ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-full px-4 text-[15px] font-semibold ${tab === k ? "bg-ink text-white" : "text-ink/70 hover:text-ink"}`}>
          {l}
        </Link>
      ))}
    </nav>
  );

  if (tab === "signins") {
    const events = await loadSecurityEvents(ctx);
    return (
      <>
        <PageHeader title="Activity log" crumbs={[{ label: "Settings", href: "/admin/settings" }]} lead="Failed sign-ins and refused admin attempts. A few are normal; many from one address can mean someone is guessing." />
        {tabs}
        {events.length ? (
          <ul className="divide-y divide-line overflow-hidden rounded-[24px] bg-white">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                <span className="w-32 shrink-0 text-sm text-ink/60">{fmt.dateTime(e.at)}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{eventLabels[e.type] ?? e.type}</span>
                  {e.detail ? <span className="text-ink/70"> · {e.detail}</span> : null}
                  <span className="block truncate text-sm text-ink/60">
                    {e.email ?? "unknown account"}
                    {e.ip ? ` · ${e.ip}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No failed sign-ins" body="Nobody has tried and failed to get in recently." />
        )}
      </>
    );
  }

  const { items, total, actions } = await loadAudit(ctx, q);
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE));
  const href = (page: number) => {
    const p = new URLSearchParams();
    if (q.action) p.set("action", q.action);
    if (q.search) p.set("q", q.search);
    if (q.from) p.set("from", q.from);
    if (q.to) p.set("to", q.to);
    if (page > 1) p.set("page", String(page));
    const s = p.toString();
    return `/admin/settings/activity${s ? `?${s}` : ""}`;
  };
  const filtered = Boolean(q.action || q.search || q.from || q.to);

  return (
    <>
      <PageHeader title="Activity log" crumbs={[{ label: "Settings", href: "/admin/settings" }]} lead="Every change made in this admin: who did it, when, and from where. It can't be edited." />
      {tabs}
      <form method="get" action="/admin/settings/activity" className="rounded-[24px] bg-white p-4 sm:p-5" aria-label="Filter the activity log">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto_auto_auto] lg:items-end">
          <div>
            <label htmlFor="a-action" className="mb-1 block text-sm font-semibold">
              What happened
            </label>
            <select id="a-action" name="action" defaultValue={q.action ?? ""} className={input}>
              <option value="">Everything</option>
              {actions.map((x) => (
                <option key={x.action} value={x.action}>
                  {label(x.action)} ({x.count})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="a-q" className="mb-1 block text-sm font-semibold">
              Search
            </label>
            <input id="a-q" name="q" type="search" defaultValue={q.search} placeholder="Email, action or ID" className={input} />
          </div>
          <div>
            <label htmlFor="a-from" className="mb-1 block text-sm font-semibold">
              From
            </label>
            <input id="a-from" name="from" type="date" defaultValue={q.from} className={input.replace("w-full", "w-full lg:w-auto")} />
          </div>
          <div>
            <label htmlFor="a-to" className="mb-1 block text-sm font-semibold">
              To
            </label>
            <input id="a-to" name="to" type="date" defaultValue={q.to} className={input.replace("w-full", "w-full lg:w-auto")} />
          </div>
          <div className="flex gap-2">
            <button type="submit" className={btn.primary}>
              Show
            </button>
            {filtered ? (
              <Link href="/admin/settings/activity" className={btn.secondary}>
                Clear
              </Link>
            ) : null}
          </div>
        </div>
      </form>

      <p className="mb-2 mt-5 text-sm text-ink/65" aria-live="polite">
        {total} {total === 1 ? "entry" : "entries"}
        {pages > 1 ? ` · page ${q.page} of ${pages}` : ""}
      </p>
      {items.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[24px] bg-white">
          {items.map((r) => {
            const to = entityHref(r);
            const sum = summary(r.data);
            return (
              <li key={r.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                <span className="w-32 shrink-0 text-sm text-ink/60">{fmt.dateTime(r.at)}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{label(r.action)}</span>
                  {r.entityId ? (
                    to ? (
                      <>
                        {" "}
                        <Link href={to} className="rounded font-semibold text-brand underline-offset-4 hover:underline">
                          {r.entityId}
                        </Link>
                      </>
                    ) : (
                      <span className="font-mono text-sm text-ink/70"> {r.entityId}</span>
                    )
                  ) : null}
                  {sum ? <span className="block truncate text-sm text-ink/65">{sum}</span> : null}
                </span>
                <span className="w-full truncate text-sm text-ink/60 sm:w-auto">
                  {r.actorEmail ?? "system"}
                  {r.ip ? ` · ${r.ip}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title={filtered ? "Nothing matches" : "No activity yet"} body={filtered ? "Try a wider date range or another filter." : "Changes made in the admin will be listed here."} action={filtered ? { href: "/admin/settings/activity", label: "Clear filters" } : undefined} />
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-5 flex gap-2">
          {q.page > 1 ? (
            <Link href={href(q.page - 1)} className={btn.secondary}>
              Newer
            </Link>
          ) : null}
          {q.page < pages ? (
            <Link href={href(q.page + 1)} className={btn.secondary}>
              Older
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
