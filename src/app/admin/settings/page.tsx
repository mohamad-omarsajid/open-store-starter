import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAllSettings } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { GeneralForm } from "@/components/admin/settings-form";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "General settings" };

export default function GeneralSettingsPage() {
  return (
    <Suspense fallback={<Skeleton rows={2} />}>
      <General />
    </Suspense>
  );
}

async function General() {
  const ctx = await requireAdmin("/admin/settings");
  if (!allowed(ctx)) return null;
  const d = await loadAllSettings(ctx);
  return (
    <>
      <PageHeader title="General" crumbs={[{ label: "Settings" }]} lead="Contact details and currencies. Saving asks for a fresh code from your authenticator app." />
      <GeneralForm store={d.store} currency={d.currency} />
    </>
  );
}
