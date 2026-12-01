import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadPages } from "@/components/admin/data";
import { PageHeader, Skeleton, btn } from "@/components/admin/ui";
import { PagesList } from "@/components/admin/pages-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Pages" };

export default function PagesPage() {
  return (
    <Suspense fallback={<Skeleton rows={2} />}>
      <Pages />
    </Suspense>
  );
}

async function Pages() {
  const ctx = await requireAdmin("/admin/pages");
  if (!allowed(ctx)) return null;
  const pages = await loadPages(ctx);
  return (
    <>
      <PageHeader title="Pages" crumbs={[{ label: "Online store" }]} lead="Simple text pages such as About us or Delivery and returns. Each one lives at /pages/its-address.">
        <Link href="/admin/pages/new" className={btn.primary}>
          New page
        </Link>
      </PageHeader>
      <PagesList pages={pages} />
    </>
  );
}
