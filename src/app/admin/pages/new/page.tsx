import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadPages } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { PageForm } from "@/components/admin/pages-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "New page" };

export default function NewPagePage() {
  return (
    <Suspense fallback={<Skeleton rows={2} />}>
      <NewPage />
    </Suspense>
  );
}

async function NewPage() {
  const ctx = await requireAdmin("/admin/pages/new");
  if (!allowed(ctx)) return null;
  const pages = await loadPages(ctx);
  return (
    <>
      <PageHeader title="New page" crumbs={[{ label: "Online store" }, { label: "Pages", href: "/admin/pages" }]} lead="Write the text, then switch on Published when it's ready." />
      <PageForm initial={null} takenSlugs={pages.map((p) => p.slug)} />
    </>
  );
}
