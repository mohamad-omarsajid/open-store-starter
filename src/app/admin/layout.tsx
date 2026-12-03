import { Suspense } from "react";
import type { Metadata } from "next";
import { SignOutButton } from "@/components/account/sign-out-button";
import { AdminShell } from "@/components/admin/shell";
import { loadSite } from "@/components/site-data";
import Link from "next/link";
import { requireAdmin } from "@/components/admin/guard";
import { TwoFactorScreen } from "@/components/admin/two-factor";
import { AdminLoginScreen, FirstPasswordScreen } from "@/components/admin/admin-password";

/**
 * The admin is signed-in only and always rendered fresh, so skip Next's "instant
 * navigation" check here: it can't pass a page that sends signed-out visitors to
 * /signin, and in development it showed that as red errors on every admin page.
 */
export const instant = false;

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false, nocache: true },
};

/* The shop header, footer and loader live in app/(store)/layout.tsx, so the admin never loads them. */
const css = `
/* The shop now uses a white page, so the admin keeps a soft grey page behind its white panels. */
#admin-shell { --color-surface: #f2f2ef; --color-brand-soft: #e6e6e2; background: var(--color-surface); }
.admin-drawer[open] { animation: admin-drawer-in 200ms ease-out; }
@keyframes admin-drawer-in { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }
[data-print-doc] { display: none; }
@media print {
  @page { margin: 14mm; }
  body { background: #fff !important; }
  [data-noprint] { display: none !important; }
  #admin-shell { display: block !important; min-height: 0 !important; background: #fff !important; }
  [data-print-doc] { display: block !important; }
  html:not([data-print="slip"]) [data-print-doc="slip"],
  html[data-print="slip"] [data-print-doc="invoice"] { display: none !important; }
}
`;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <style>{css}</style>
      <div id="admin-root" hidden />
      <Suspense fallback={<ShellFallback />}>
        <Gate>{children}</Gate>
      </Suspense>
    </>
  );
}

/** Nothing admin-specific renders until the gate has passed. */
async function Gate({ children }: { children: React.ReactNode }) {
  const ctx = await requireAdmin("/admin");
  if (ctx.mode === "login") return <AdminLoginScreen localDefault={ctx.localDefault} />;
  if (ctx.mode === "password") return <FirstPasswordScreen />;
  if (ctx.mode === "2fa") return <TwoFactorScreen code={ctx.code} message={ctx.message} />;
  if (ctx.mode === "refused") return <Refused message={ctx.message} />;
  const site = await loadSite();
  return (
    <AdminShell mode={ctx.mode} who={ctx.mode === "live" ? ctx.user.email : undefined} brand={{ name: site.brand.name, logoUrl: site.brand.logoUrl }}>
      {children}
    </AdminShell>
  );
}

function ShellFallback() {
  return (
    <div aria-busy className="min-h-dvh bg-surface lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <div className="hidden border-r border-line bg-white lg:block" />
      <div className="px-4 pt-8 sm:px-8">
        <div className="h-10 w-56 animate-pulse rounded-2xl bg-line" />
        <div className="mt-6 h-40 animate-pulse rounded-[24px] bg-white" />
      </div>
    </div>
  );
}

function Refused({ message }: { message: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-4 py-10">
      <div className="w-full max-w-md rounded-[24px] bg-white p-6 text-center sm:p-8">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.04em]">No access</h1>
        <p className="mt-2 text-ink/70">{message}. The admin is only open to the store owner.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <SignOutButton className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-semibold text-white disabled:opacity-60" />
          <Link href="/" className="inline-flex min-h-11 items-center rounded-full border border-line px-5 font-semibold">
            Back to the store
          </Link>
        </div>
        <p className="mt-3 text-sm text-ink/55">Sign out, then open the admin again and enter the admin password.</p>
      </div>
    </div>
  );
}
