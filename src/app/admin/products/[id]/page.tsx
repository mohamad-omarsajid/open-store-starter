import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { loadSite } from "@/components/site-data";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadProductEdit } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { ProductForm } from "@/components/admin/product-form";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Edit product" };

export default function ProductEditPage({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  const { id } = await params;
  const ctx = await requireAdmin(`/admin/products/${id}`);
  if (!allowed(ctx)) return null;
  const data = await loadProductEdit(ctx, id);
  if (!data) notFound();
  const p = data.product;

  return (
    <>
      <PageHeader
        title={p.name}
        crumbs={[{ label: "Catalog" }, { label: "Products", href: "/admin/products" }]}
        lead={`${p.brand} · ${p.variants.length} ${p.variants.length === 1 ? p.optionName.toLowerCase() : `${p.optionName.toLowerCase()}s`}`}
      />
      <ProductForm storeName={(await loadSite()).brand.name} categories={data.categories} initial={p} />
    </>
  );
}
