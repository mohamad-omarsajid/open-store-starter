import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadShipping } from "@/components/admin/data";
import Link from "next/link";
import { PageHeader, Skeleton, btn } from "@/components/admin/ui";
import { ShippingEditor } from "@/components/admin/shipping-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Shipping" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ShippingPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Shipping searchParams={searchParams} />
    </Suspense>
  );
}

async function Shipping({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const ctx = await requireAdmin("/admin/shipping");
  if (!allowed(ctx)) return null;
  const zones = await loadShipping(ctx);
  const covered = zones.some((z) => z.countries.includes("*"));
  return (
    <>
      <PageHeader
        title="Shipping"
        crumbs={[{ label: "Online store" }]}
        lead={`${zones.length} ${zones.length === 1 ? "zone" : "zones"}. Checkout shows the rates of the zone that lists the customer's country.${
          covered ? "" : " No zone covers the rest of the world, so customers elsewhere can't check out."
        }`}
      >
        <Link href="/admin/shipping?new=1" className={btn.primary}>
          New zone
        </Link>
      </PageHeader>
      <ShippingEditor key={sp.new === "1" ? "new" : "list"} zones={zones} startNew={sp.new === "1"} />
    </>
  );
}
