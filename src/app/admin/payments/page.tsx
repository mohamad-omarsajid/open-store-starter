import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadPayments } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { ManualMethods, ProviderForm } from "@/components/admin/settings-form";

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
  const { providers, manual } = await loadPayments(ctx);
  const on = [...providers.filter((p) => p.connected).map((p) => p.name), ...manual.filter((m) => m.enabled).map((m) => m.name)];
  const international = providers.filter((p) => p.kind === "online" && p.id !== "jazzcash");
  const pakistan = providers.filter((p) => p.id === "jazzcash");
  const offline = providers.filter((p) => p.kind === "offline");
  const group = (title: string, lead: string, list: typeof providers) =>
    list.length ? (
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <p className="text-[15px] text-ink/65">{lead}</p>
        </div>
        {list.map((p) => (
          <ProviderForm key={p.id} provider={p} />
        ))}
      </section>
    ) : null;
  return (
    <>
      <PageHeader
        title="Payments"
        crumbs={[{ label: "Online store" }]}
        lead={`${on.length ? `Customers can pay by ${on.join(", ")}.` : "No payment method is connected, so nobody can check out."} Connect an account by switching it on and pasting its keys. Saved keys are never shown again: only their last 4 characters.`}
      />
      <div className="space-y-8">
        {group("International", "Cards and PayPal for customers anywhere.", international)}
        {group("Pakistan", "JazzCash wallet and cards, charged in PKR.", pakistan)}
        {group("Pay on delivery", "No account needed: you collect the money yourself.", offline)}
        <ManualMethods methods={manual} />
      </div>
    </>
  );
}
