import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadPage } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { PageForm } from "@/components/admin/pages-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Edit page" };

type Params = Promise<{ id: string }>;

export default function EditPagePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton rows={2} />}>
      <EditPage params={params} />
    </Suspense>
  );
}

async function EditPage({ params }: { params: Params }) {
  const { id } = await params;
  const ctx = await requireAdmin(`/admin/pages/${id}`);
  if (!allowed(ctx)) return null;
  const page = await loadPage(ctx, id);
  if (!page) notFound();
  return (
    <>
      <PageHeader title={page.title || "Untitled page"} crumbs={[{ label: "Online store" }, { label: "Pages", href: "/admin/pages" }]} />
      <PageForm initial={page} takenSlugs={[]} />
    </>
  );
}
