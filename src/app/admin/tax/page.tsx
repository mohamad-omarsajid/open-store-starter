import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadTax } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { TaxEditor } from "@/components/admin/tax-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Tax" };

export default function TaxPage() {
  return (
    <Suspense fallback={<Skeleton rows={2} />}>
      <Tax />
    </Suspense>
  );
}

async function Tax() {
  const ctx = await requireAdmin("/admin/tax");
  if (!allowed(ctx)) return null;
  const { settings, rates } = await loadTax(ctx);
  return (
    <>
      <PageHeader
        title="Tax"
        crumbs={[{ label: "Online store" }]}
        lead={
          settings.enabled
            ? `Tax is on, with ${rates.length} ${rates.length === 1 ? "rate" : "rates"}. Store prices ${settings.pricesIncludeTax ? "include" : "don't include"} tax.`
            : "Tax is off: checkout adds no tax."
        }
      />
      <TaxEditor settings={settings} rates={rates} />
    </>
  );
}
