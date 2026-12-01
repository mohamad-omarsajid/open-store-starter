import "server-only";
import { revalidateTag } from "next/cache";

/** Cache tags used by the cached catalog reads in src/lib/catalog.ts. */
export const CATALOG_TAG = "catalog";
export const productTag = (slug: string) => `product:${slug}`;

/**
 * Marks cached catalog data stale after a write (stock, price, product edits).
 * Safe to call outside a request (scripts, tests): it just does nothing there.
 */
export function invalidateCatalog(...slugs: string[]) {
  try {
    revalidateTag(CATALOG_TAG, "max");
    for (const slug of slugs) revalidateTag(productTag(slug), "max");
  } catch {
    /* not inside a Next.js request */
  }
}
