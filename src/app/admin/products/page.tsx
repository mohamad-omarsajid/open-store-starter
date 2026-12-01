import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadProductRows } from "@/components/admin/data";
import Link from "next/link";
import { EmptyState, PageHeader, Skeleton, btn } from "@/components/admin/ui";
import { ProductsTable } from "@/components/admin/products-table";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}

async function Products({ searchParams }: { searchParams: PageProps<"/admin/products">["searchParams"] }) {
  const ctx = await requireAdmin("/admin/products");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const lowOnly = sp.low === "1" || sp.stock === "low";
  const rows = await loadProductRows(ctx);

  return (
    <>
      <PageHeader
        title="Products"
        crumbs={[{ label: "Catalog" }]}
        lead={rows.length ? `${rows.length} products, ${rows.reduce((s, r) => s + r.variants.length, 0)} variants. Select rows to change prices or stock in bulk.` : undefined}
      >
        <Link href="/admin/products/new" className={btn.primary}>
          New product
        </Link>
      </PageHeader>
      {rows.length ? (
        <ProductsTable rows={rows} initialQuery={q} initialLowOnly={lowOnly} />
      ) : (
        <EmptyState title="No products yet" body="Add your first product, or import a CSV from the products list once there is one." action={{ href: "/admin/products/new", label: "New product" }} />
      )}
    </>
  );
}
