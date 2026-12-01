import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { getDb, hasDatabase } from "@/db";
import { demoPages, getPublishedPage, listFooterPagesDb, listPublishedPages, pageHref, pageParagraphs, type PublicPage } from "./service";

export const PAGES_TAG = "pages";

/** A published page by slug (null if missing or unpublished). Cached, tag "pages". */
export async function getPage(slug: string): Promise<PublicPage | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(PAGES_TAG);
  if (hasDatabase()) return getPublishedPage(getDb(), slug);
  const p = demoPages.find((d) => d.slug === slug.toLowerCase() && d.published);
  return p
    ? {
        slug: p.slug,
        title: p.title,
        body: p.body,
        paragraphs: pageParagraphs(p.body),
        seoTitle: p.seoTitle ?? null,
        seoDescription: p.seoDescription ?? null,
        updatedAt: new Date(0).toISOString(),
      }
    : null;
}

/** Published pages ticked "Show in footer", in the admin's order. */
export async function listFooterPages(): Promise<{ slug: string; title: string; href: string }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(PAGES_TAG);
  if (hasDatabase()) return listFooterPagesDb(getDb());
  return demoPages.filter((p) => p.published && p.showInFooter).map((p) => ({ slug: p.slug, title: p.title, href: pageHref(p.slug) }));
}

/** Slugs of every published page, for generateStaticParams in app/(store)/pages/[slug]. */
export async function listPageSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(PAGES_TAG);
  if (hasDatabase()) return (await listPublishedPages(getDb())).map((p) => p.slug);
  return demoPages.filter((p) => p.published).map((p) => p.slug);
}

export function invalidatePages() {
  try {
    revalidateTag(PAGES_TAG, { expire: 0 });
  } catch {
    /* outside a request */
  }
}
