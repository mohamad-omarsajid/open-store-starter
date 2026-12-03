import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAllSettings } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { SecuritySection } from "@/components/admin/settings-form";
import { ChangePasswordForm } from "@/components/admin/admin-password";
import { Panel } from "@/components/admin/ui";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Password & security" };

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
      <PageHeader title="Password & security" crumbs={[{ label: "Settings", href: "/admin/settings" }]} lead="Who can get into this admin, and how." />
      <div id="password" className="scroll-mt-6">
        <Panel title="Admin password">
          <p className="text-[15px] text-ink/70">Changing it signs out every other browser that is signed in to the admin. This browser stays signed in.</p>
          {ctx.mode === "live" ? <ChangePasswordForm /> : <p className="mt-3 text-sm text-ink/60">Connect a database to set a password.</p>}
        </Panel>
      </div>
      <div className="mt-6" />
      <SecuritySection totp={d.totp} security={d.security} />
    </>
  );
}
