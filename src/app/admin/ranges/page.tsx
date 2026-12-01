import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAttribute } from "@/components/admin/data";
import { PageHeader, Skeleton, btn } from "@/components/admin/ui";
import { AttributeLabelForm, TaxonomyEditor } from "@/components/admin/taxonomy-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = { title: "Ranges" };

export default function RangesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Ranges searchParams={searchParams} />
    </Suspense>
  );
}

async function Ranges({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAdmin("/admin/ranges");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const { items, attributeLabel } = await loadAttribute(ctx, "stage");
  return (
    <>
      <PageHeader
        title="Ranges"
        crumbs={[{ label: "Catalog" }]}
        lead="Groups such as New in, Essentials or Limited edition. Shoppers can filter by them; they have no photo."
      >
        <Link href="/admin/ranges?new=1" className={btn.primary}>
          New range
        </Link>
      </PageHeader>
      <AttributeLabelForm attrKey="stage" label={attributeLabel} />
      <TaxonomyEditor key={sp.new === "1" ? "new" : "list"} kind="stage" noun="range" items={items} startNew={sp.new === "1"} />
    </>
  );
}
