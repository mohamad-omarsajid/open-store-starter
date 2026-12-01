import type { Metadata } from "next";
import { getMaintenanceInfo } from "@/server/site";
import { loadSite } from "@/components/site-data";
import { ThemeStyle } from "@/components/theme-style";

export const metadata: Metadata = { title: "Back soon", robots: { index: false } };

/**
 * Shown (with a 503) while maintenance mode is on in /admin → Settings.
 * The backend proxy sends storefront visitors here; admins can still browse.
 */
export default async function MaintenancePage() {
  const [info, site] = await Promise.all([getMaintenanceInfo(), loadSite()]);
  const message = info.message || "We're making some improvements. Please check back soon.";
  return (
    <>
      <ThemeStyle theme={site.theme} announcement={site.announcement} />
      <main className="grid min-h-dvh place-items-center bg-surface px-6 text-ink">
        <div className="max-w-md text-center">
          {site.brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo of unknown size/format
            <img src={site.brand.logoUrl} alt={site.brand.name} style={{ height: site.brand.logoHeight }} className="mx-auto w-auto" />
          ) : (
            <p className="font-display text-3xl font-extrabold uppercase tracking-[-0.04em]">{site.brand.name}</p>
          )}
          <h1 className="mt-10 font-display text-[clamp(1.8rem,4vw,2.6rem)] font-semibold tracking-[-0.02em]">Back soon</h1>
          <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-ink/70">{message}</p>
          <p className="mt-10 text-[12px] uppercase tracking-[0.12em] text-ink/50">Your bag and wishlist are saved on this device.</p>
        </div>
      </main>
    </>
  );
}
