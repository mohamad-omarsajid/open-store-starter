import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { adminNow, loadCoupons } from "@/components/admin/data";
import Link from "next/link";
import { PageHeader, Skeleton, btn } from "@/components/admin/ui";
import { CouponsView } from "@/components/admin/coupons-view";
import { money } from "@/components/admin/format";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Coupons" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CouponsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Coupons searchParams={searchParams} />
    </Suspense>
  );
}

async function Coupons({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const ctx = await requireAdmin("/admin/coupons");
  if (!allowed(ctx)) return null;
  const { now } = adminNow(ctx);
  const { coupons, products, categories } = await loadCoupons(ctx);
  const used = coupons.reduce((n, c) => n + c.redemptions, 0);
  const given = coupons.reduce((n, c) => n + c.discountGiven, 0);
  const revenue = coupons.reduce((n, c) => n + c.revenue, 0);

  return (
    <>
      <PageHeader
        title="Coupons"
        crumbs={[{ label: "Marketing" }]}
        lead={
          used
            ? `Coupons were used on ${used} orders, bringing in ${money(revenue)} for ${money(given)} given away.`
            : "Discount codes for a percentage, a fixed amount or free delivery."
        }
      >
        <Link href="/admin/coupons?new=1" className={btn.primary}>
          New coupon
        </Link>
      </PageHeader>
      <CouponsView
        key={sp.new === "1" ? "new" : "list"}
        startNew={sp.new === "1"}
        coupons={coupons}
        products={products.map((p) => ({ id: p.id, label: p.name }))}
        categories={categories}
        now={now}
      />
    </>
  );
}
