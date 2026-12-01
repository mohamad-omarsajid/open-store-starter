import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadDatabaseStatus } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { DatabasePanel } from "@/components/admin/database-panel";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Database" };

export default function DatabasePage() {
  return (
    <Suspense fallback={<Skeleton rows={2} />}>
      <Database />
    </Suspense>
  );
}

async function Database() {
  const ctx = await requireAdmin("/admin/settings/database");
  if (!allowed(ctx)) return null;
  const status = await loadDatabaseStatus(ctx);
  return (
    <>
      <PageHeader title="Database" crumbs={[{ label: "Settings", href: "/admin/settings" }]} lead="Where the shop keeps its products, orders and settings." />
      <DatabasePanel status={status} mode={ctx.mode} />
    </>
  );
}
