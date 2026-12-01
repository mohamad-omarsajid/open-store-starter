import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/server/seo";
import { appUrl } from "@/server/payments/config";

/** sitemap.xml: home, shop, every active product, category and department listing. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const entries = await getSitemapEntries();
  return entries.map((e) => ({
    url: `${base}${e.path.replace(/&/g, "&amp;")}`,
    lastModified: e.lastModified,
    priority: e.priority,
  }));
}
