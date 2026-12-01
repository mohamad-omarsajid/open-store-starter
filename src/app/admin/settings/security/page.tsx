import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAllSettings } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { SecuritySection } from "@/components/admin/settings-form";

export const metadata: Metadata = { title: "Security" };

export default function SecurityPage() {
  return (
    <Suspense fallback={<Skeleton rows={1} />}>
      <Security />
    </Suspense>
  );
}

async function Security() {
  const ctx = await requireAdmin("/admin/settings/security");
  if (!allowed(ctx)) return null;
  const d = await loadAllSettings(ctx);
  return (
    <>
      <PageHeader title="Security & 2FA" crumbs={[{ label: "Settings", href: "/admin/settings" }]} lead="Who can get into this admin, and how." />
      <SecuritySection totp={d.totp} security={d.security} />
    </>
  );
}
