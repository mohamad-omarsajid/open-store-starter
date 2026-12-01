import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadInventory } from "@/components/admin/data";
import { Icon, PageHeader, Skeleton, btn, input } from "@/components/admin/ui";
import { InventoryList } from "@/components/admin/inventory-list";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Inventory searchParams={searchParams} />
    </Suspense>
  );
}

async function Inventory({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAdmin("/admin/inventory");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const low = sp.low === "1";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const rows = await loadInventory(ctx, { low, search: q });
  const out = rows.filter((r) => r.stock === 0).length;
  const lowN = rows.filter((r) => r.stock > 0 && r.stock <= r.lowStockThreshold).length;
  const qs = (patch: { low?: boolean; q?: string }) => {
    const p = new URLSearchParams();
    if (patch.low ?? low) p.set("low", "1");
    if ((patch.q ?? q) !== "") p.set("q", patch.q ?? q);
    const s = p.toString();
    return `/admin/inventory${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Inventory"
        crumbs={[{ label: "Catalog" }]}
        lead={
          out || lowN
            ? `${out} sold out and ${lowN} running low${low ? "" : ` out of ${rows.length} variants`}. Sold-out variants can't be bought, so restock those first.`
            : `${rows.length} variants, none low on stock.`
        }
      />
      <form method="get" action="/admin/inventory" role="search" className="flex flex-wrap gap-2">
        {low ? <input type="hidden" name="low" value="1" /> : null}
        <label htmlFor="inv-q" className="sr-only">
          Search inventory
        </label>
        <div className="relative min-w-0 flex-1 basis-64">
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink/45" />
          <input id="inv-q" name="q" type="search" defaultValue={q} placeholder="Product name or SKU" className={`${input} pl-11`} />
        </div>
        <button type="submit" className={btn.primary}>
          Search
        </button>
        <Link href={qs({ low: !low })} aria-current={low ? "true" : undefined} className={`${btn.secondary} ${low ? "!border-ink !bg-ink !text-white" : ""}`}>
          Low stock only
        </Link>
      </form>
      <p className="mb-2 mt-5 text-sm text-ink/65" aria-live="polite">
        {rows.length} {rows.length === 1 ? "variant" : "variants"}, lowest stock first. Every change is kept in the history with who made it.
      </p>
      <InventoryList rows={rows} />
    </>
  );
}
