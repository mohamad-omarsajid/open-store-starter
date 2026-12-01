import "server-only";
import { withSiteDefaults, type SiteConfig } from "@/config/site";
import { getTaxonomy } from "@/server/catalog/cached";
import { getSiteConfig } from "@/server/site";

/**
 * Server-side reads for the storefront's editable content.
 * The site config comes from the backend's cached `site` setting (edited in
 * /admin → Appearance); taxonomy (departments, categories, their photos and
 * order) from the catalogue. Both fall back to the demo defaults with no DB.
 */
export async function loadSite(): Promise<SiteConfig> {
  return withSiteDefaults(await getSiteConfig());
}

export type Dept = { id: string; label: string; photo: string | null };
export type Cat = { id: string; label: string; blurb: string; photo: string | null };
export type Taxonomy = { departments: Dept[]; categories: Cat[]; ranges: { id: string; label: string }[] };

export async function loadTaxonomy(): Promise<Taxonomy> {
  const t = await getTaxonomy();
  const attr = (key: string) => t.attributes.find((a) => a.key === key)?.values ?? [];
  return {
    departments: attr("audience").map((v) => ({ id: v.id, label: v.label, photo: v.photo ?? null })),
    categories: t.categories.map((c) => ({ id: c.id, label: c.label, blurb: c.blurb ?? "", photo: c.photo ?? null })),
    ranges: attr("stage").map((v) => ({ id: v.id, label: v.label })),
  };
}
