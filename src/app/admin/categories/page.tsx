import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadCategories } from "@/components/admin/data";
import { PageHeader, Skeleton, btn } from "@/components/admin/ui";
import { TaxonomyEditor } from "@/components/admin/taxonomy-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = { title: "Categories" };

export default function CategoriesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Categories searchParams={searchParams} />
    </Suspense>
  );
}

async function Categories({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAdmin("/admin/categories");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const items = await loadCategories(ctx);
  return (
    <>
      <PageHeader
        title="Categories"
        crumbs={[{ label: "Catalog" }]}
        lead="What kind of item it is. Shoppers filter by these, and the home page shows a tile for each, in this order."
      >
        <Link href="/admin/categories?new=1" className={btn.primary}>
          New category
        </Link>
      </PageHeader>
      <TaxonomyEditor key={sp.new === "1" ? "new" : "list"} kind="category" noun="category" items={items} startNew={sp.new === "1"} />
    </>
  );
}
