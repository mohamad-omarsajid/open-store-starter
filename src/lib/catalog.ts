import "server-only";

/**
 * Catalog data layer used by pages. Same names and return shapes as before,
 * now async: reads come from Postgres (cached with Cache Components, tag
 * "catalog"), or from src/data/seed.ts when DATABASE_URL isn't set.
 */
export {
  listProducts,
  countProducts,
  getProduct,
  getProductsByIds,
  allSlugs,
  allBrands,
  popular,
  deals,
  featured,
  topForAudience,
  related,
  didYouMean,
  suggest,
  getTaxonomy,
  quoteCart,
} from "@/server/catalog/cached";
export { toCard } from "@/server/catalog/card";

export type QuoteLine = { variantId: string; qty: number };
export type CartQuote = Awaited<ReturnType<typeof import("@/server/catalog/cached").quoteCart>>;
