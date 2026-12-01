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

export const metadata: Metadata = { title: "Departments" };

export default function DepartmentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Departments searchParams={searchParams} />
    </Suspense>
  );
}

async function Departments({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAdmin("/admin/departments");
  if (!allowed(ctx)) return null;
  const sp = await searchParams;
  const { items, attributeLabel } = await loadAttribute(ctx, "audience");
  return (
    <>
      <PageHeader
        title="Departments"
        crumbs={[{ label: "Catalog" }]}
        lead="Who it's for, or the main way the shop is split. They appear in shop filters and as big photo tiles on the home page."
      >
        <Link href="/admin/departments?new=1" className={btn.primary}>
          New department
        </Link>
      </PageHeader>
      <AttributeLabelForm attrKey="audience" label={attributeLabel} />
      <TaxonomyEditor key={sp.new === "1" ? "new" : "list"} kind="audience" noun="department" items={items} startNew={sp.new === "1"} />
    </>
  );
}
