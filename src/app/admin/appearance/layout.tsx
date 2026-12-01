import { Suspense } from "react";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadAttribute, loadCategories, loadSite } from "@/components/admin/data";
import { Skeleton } from "@/components/admin/ui";
import { AppearanceProvider } from "@/components/admin/appearance/provider";

/**
 * Appearance pages share one draft of the site config, so the owner can move
 * between Brand, Theme, Home page… and save everything together.
 */
export default function AppearanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <Load>{children}</Load>
    </Suspense>
  );
}

async function Load({ children }: { children: React.ReactNode }) {
  const ctx = await requireAdmin("/admin/appearance");
  if (!allowed(ctx)) return null;
  // Category and department tiles are edited from the home page section editor too.
  const [site, categories, departments] = await Promise.all([loadSite(ctx), loadCategories(ctx), loadAttribute(ctx, "audience")]);
  return (
    <AppearanceProvider initial={site} catalog={{ categories, departments: departments.items }}>
      {children}
    </AppearanceProvider>
  );
}
