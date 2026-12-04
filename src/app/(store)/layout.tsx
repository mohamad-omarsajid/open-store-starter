import { Suspense } from "react";
import type { Metadata } from "next";
import { StoreProvider } from "@/components/store-provider";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Toaster } from "@/components/toast";
import { CookieConsent } from "@/components/cookie-consent";
import { SiteProvider } from "@/components/site-context";
import { ColorModeGate, ThemeStyle } from "@/components/theme-style";
import { Intro } from "@/components/intro";
import { IntroGate } from "@/components/intro-gate";
import { LiveRefresh } from "@/components/live-refresh";
import { loadSite, loadTaxonomy } from "@/components/site-data";

/** Title, description, favicon and share image all come from /admin → Appearance. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await loadSite();
  const name = site.brand.name;
  const keywords = site.seo.keywords
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  return {
    title: { default: site.seo.homeTitle.trim() || name, template: site.seo.appendStoreName ? `%s | ${name}` : "%s" },
    description: site.seo.description,
    keywords: keywords.length ? keywords : undefined,
    icons: site.brand.faviconUrl ? { icon: site.brand.faviconUrl } : undefined,
    openGraph: site.seo.shareImage ? { images: [site.seo.shareImage], siteName: site.brand.name } : { siteName: site.brand.name },
  };
}

/** The shop: theme, announcement bar, header, footer and cart state. (/admin has its own shell.) */
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [site, taxonomy] = await Promise.all([loadSite(), loadTaxonomy()]);
  return (
    <SiteProvider value={{ site, taxonomy }}>
      <ThemeStyle theme={site.theme} announcement={site.announcement} intro={site.intro} />
      <ColorModeGate allow={site.theme.allowDarkMode} />
      {/* Opening animation: every full page load (or once per visit), never on in-app navigation */}
      <IntroGate intro={site.intro} />
      <Intro config={site.intro} brand={site.brand} />
      <StoreProvider>
        <div className="store-root flex min-h-dvh flex-col">
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
          <Toaster />
          <CookieConsent />
          {/* Reads the URL, so it waits for the browser (never blocks the page from prerendering). */}
          <Suspense fallback={null}>
            <LiveRefresh />
          </Suspense>
        </div>
      </StoreProvider>
    </SiteProvider>
  );
}
