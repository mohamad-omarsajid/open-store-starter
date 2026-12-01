import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAllSettings } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { MaintenanceForm } from "@/components/admin/settings-form";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Maintenance" };

export default function MaintenancePage() {
  return (
    <Suspense fallback={<Skeleton rows={1} />}>
      <Maintenance />
    </Suspense>
  );
}

async function Maintenance() {
  const ctx = await requireAdmin("/admin/settings/maintenance");
  if (!allowed(ctx)) return null;
  const d = await loadAllSettings(ctx);
  return (
    <>
      <PageHeader
        title="Maintenance"
        crumbs={[{ label: "Settings", href: "/admin/settings" }]}
        lead={d.maintenance.enabled ? "The shop is closed right now: shoppers only see your message." : "The shop is open. Close it while you make big changes."}
      />
      <MaintenanceForm initial={d.maintenance} />
    </>
  );
}
