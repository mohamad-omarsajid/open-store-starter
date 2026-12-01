import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb, hasDatabase } from "@/db";
import { rows } from "@/db/types";
import { products as seedProducts } from "@/data/seed";
import { audiences, categories } from "@/config/store";
import { CATALOG_TAG } from "./cache";
import { PAGES_TAG } from "./pages/cached";
import { demoPages, listPublishedPages, pageHref } from "./pages/service";

export type SitemapEntry = { path: string; lastModified: string; priority: number };

/**
 * Everything sitemap.xml should list: home, shop, every active product, every category
 * and department listing. Paths are relative; the frontend's app/sitemap.ts adds APP_URL.
 */
export async function getSitemapEntries(): Promise<SitemapEntry[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG, PAGES_TAG);
  const now = new Date().toISOString();
  const base: SitemapEntry[] = [
    { path: "/", lastModified: now, priority: 1 },
    { path: "/shop", lastModified: now, priority: 0.8 },
  ];
  if (!hasDatabase()) {
    return [
      ...base,
      ...categories.map((c) => ({ path: `/shop?cat=${c.id}`, lastModified: now, priority: 0.7 })),
      ...audiences.map((a) => ({ path: `/shop?collection=${a.id}`, lastModified: now, priority: 0.7 })),
      ...seedProducts.map((p) => ({ path: `/product/${p.slug}`, lastModified: now, priority: 0.6 })),
      ...demoPages.filter((p) => p.published).map((p) => ({ path: pageHref(p.slug), lastModified: now, priority: 0.5 })),
    ];
  }
  const db = getDb();
  const [prods, cats, depts, pagesList] = await Promise.all([
    rows<{ slug: string; updated_at: Date | string }>(await db.execute(sql`select slug, updated_at from products where status = 'active' order by slug`)),
    rows<{ id: string; updated_at: Date | string }>(await db.execute(sql`select id, updated_at from categories order by sort`)),
    rows<{ slug: string }>(await db.execute(sql`select slug from attribute_values where attribute_id = 'audience' order by sort`)),
    listPublishedPages(db),
  ]);
  return [
    ...base,
    ...cats.map((c) => ({ path: `/shop?cat=${encodeURIComponent(c.id)}`, lastModified: new Date(c.updated_at).toISOString(), priority: 0.7 })),
    ...depts.map((d) => ({ path: `/shop?collection=${encodeURIComponent(d.slug)}`, lastModified: now, priority: 0.7 })),
    ...prods.map((p) => ({ path: `/product/${encodeURIComponent(p.slug)}`, lastModified: new Date(p.updated_at).toISOString(), priority: 0.6 })),
    ...pagesList.map((p) => ({ path: pageHref(p.slug), lastModified: p.updatedAt.toISOString(), priority: 0.5 })),
  ];
}
