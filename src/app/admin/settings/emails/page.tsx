import { Suspense } from "react";
import type { Metadata } from "next";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAllSettings } from "@/components/admin/data";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { EmailForm } from "@/components/admin/settings-form";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Email templates" };

export default function EmailsPage() {
  return (
    <Suspense fallback={<Skeleton rows={1} />}>
      <Emails />
    </Suspense>
  );
}

async function Emails() {
  const ctx = await requireAdmin("/admin/settings/emails");
  if (!allowed(ctx)) return null;
  const d = await loadAllSettings(ctx);
  return (
    <>
      <PageHeader title="Email templates" crumbs={[{ label: "Settings", href: "/admin/settings" }]} lead="What customers see in the emails sent when their order changes." />
      <EmailForm initial={{ statusSubject: d.emailTemplates.statusSubject, footer: d.emailTemplates.footer }} storeName={d.store.name} />
    </>
  );
}
