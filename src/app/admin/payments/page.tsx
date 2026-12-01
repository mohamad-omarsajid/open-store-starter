import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAllSettings } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { ProviderForm } from "@/components/admin/settings-form";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage() {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Payments />
    </Suspense>
  );
}

async function Payments() {
  const ctx = await requireAdmin("/admin/payments");
  if (!allowed(ctx)) return null;
  const { providers } = await loadAllSettings(ctx);
  const on = providers.filter((p) => p.enabled).map((p) => p.name);
  return (
    <>
      <PageHeader
        title="Payments"
        crumbs={[{ label: "Online store" }]}
        lead={`${on.length ? `Customers can pay by ${on.join(", ")}.` : "No payment method is on, so nobody can check out."} Saved keys are never shown again: only their last 4 characters.`}
      />
      <div className="space-y-4">
        {providers.map((p) => (
          <ProviderForm key={p.id} provider={p} />
        ))}
      </div>
    </>
  );
}
