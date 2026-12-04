import "server-only";
import { revalidateTag } from "next/cache";

/** Cache tags used by the cached catalog reads in src/lib/catalog.ts. */
export const CATALOG_TAG = "catalog";
export const productTag = (slug: string) => `product:${slug}`;

/**
 * Expires cached catalog data after a write (stock, price, product edits): the next
 * request (including an open shop page refreshing itself, see components/live-refresh) is fresh.
 * Safe to call outside a request (scripts, tests): it just does nothing there.
 */
export function invalidateCatalog(...slugs: string[]) {
  try {
    revalidateTag(CATALOG_TAG, { expire: 0 });
    for (const slug of slugs) revalidateTag(productTag(slug), { expire: 0 });
  } catch {
    /* not inside a Next.js request */
  }
}
