import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadCategoryOptions, loadSite } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { ProductForm } from "@/components/admin/product-form";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <NewProduct />
    </Suspense>
  );
}

async function NewProduct() {
  const ctx = await requireAdmin("/admin/products/new");
  if (!allowed(ctx)) return null;
  const [categories, site] = await Promise.all([loadCategoryOptions(ctx), loadSite(ctx)]);
  const variant = (label: string) => ({ id: "", label, sku: "", price: 0, compareAt: null, stock: 0, lowStockThreshold: 5, weightGrams: 0 });
  return (
    <>
      <PageHeader
        title="New product"
        crumbs={[{ label: "Catalog" }, { label: "Products", href: "/admin/products" }]}
        lead="Start as a Draft, check everything, then set it to Active to put it on the shop."
      />
      <ProductForm
        storeName={site.brand.name}
        categories={categories}
        initial={{
          id: "",
          name: "",
          slug: "",
          brand: site.brand.name,
          category: categories[0]?.id ?? "",
          summary: "",
          description: "",
          seoTitle: "",
          seoDescription: "",
          seoKeywords: "",
          status: "draft",
          featured: false,
          optionName: "Option",
          photo: null,
          photoAlt: "",
          images: [],
          art: null,
          variants: [variant("Standard")],
        }}
      />
    </>
  );
}
