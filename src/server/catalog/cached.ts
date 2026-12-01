import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb, hasDatabase } from "@/db";
import type { Product, ProductCardData } from "@/data/types";
import type { FilterState } from "@/lib/filters";
import type { AudienceId } from "@/config/store";
import { CATALOG_TAG, productTag } from "../cache";
import * as pg from "./queries";
import type { StoreProduct } from "./queries";
import { isSeedFeatured } from "@/db/featured";
import * as mem from "./memory";

/**
 * Cached catalog reads (Cache Components). Every result is tagged "catalog" so any
 * product, stock or price write can refresh it (src/server/cache.ts). Without
 * DATABASE_URL the in-memory demo catalogue (src/data/seed.ts) answers instead.
 *
 * Never use these for money: checkout re-reads prices and stock uncached.
 */

function tag(...extra: string[]) {
  cacheLife("hours");
  cacheTag(CATALOG_TAG, ...extra);
}

export async function listProducts(f: FilterState): Promise<ProductCardData[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.listProducts(getDb(), f) : mem.listProducts(f);
}

export async function countProducts(f: FilterState): Promise<number> {
  "use cache";
  tag();
  return hasDatabase() ? pg.countProducts(getDb(), f) : mem.countProducts(f);
}

/** One product with variants, approved reviews, the Featured flag and SEO fields (title, description, keywords). */
export async function getProduct(slug: string): Promise<StoreProduct | undefined> {
  "use cache";
  tag(productTag(slug));
  if (hasDatabase()) return pg.getProduct(getDb(), slug);
  const p = mem.getProduct(slug);
  return p ? { ...p, featured: isSeedFeatured(p), seo: { title: null, description: null, keywords: null } } : undefined;
}

export async function getProductsByIds(ids: string[]): Promise<ProductCardData[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.getProductsByIds(getDb(), ids) : mem.getProductsByIds(ids);
}

export async function allSlugs(): Promise<string[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.allSlugs(getDb()) : mem.allSlugs();
}

export async function allBrands(): Promise<string[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.allBrands(getDb()) : mem.allBrands();
}

export async function popular(limit = 4): Promise<ProductCardData[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.popular(getDb(), limit) : mem.popular(limit);
}

/** Products marked Featured in admin (home "Featured" section). */
export async function featured(limit = 8): Promise<ProductCardData[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.featured(getDb(), limit) : mem.featured(limit);
}

export async function deals(limit = 4): Promise<ProductCardData[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.deals(getDb(), limit) : mem.deals(limit);
}

export async function topForAudience(limit = 4): Promise<Record<AudienceId, ProductCardData[]>> {
  "use cache";
  tag();
  return (hasDatabase() ? await pg.topForAudience(getDb(), limit) : mem.topForAudience(limit)) as Record<AudienceId, ProductCardData[]>;
}

export async function related(p: Pick<Product, "id" | "audience" | "category">, limit = 4): Promise<ProductCardData[]> {
  "use cache";
  tag();
  const slim = { id: p.id, audience: p.audience, category: p.category };
  return hasDatabase() ? pg.related(getDb(), slim, limit) : mem.relatedById(p.id, limit);
}

export async function didYouMean(q: string): Promise<string[]> {
  "use cache";
  tag();
  return hasDatabase() ? pg.didYouMean(getDb(), q) : mem.didYouMean(q);
}

export async function suggest(q: string) {
  "use cache";
  tag();
  return hasDatabase() ? pg.suggest(getDb(), q) : mem.suggest(q);
}

export async function getTaxonomy() {
  "use cache";
  tag();
  return hasDatabase() ? pg.getTaxonomy(getDb()) : mem.getTaxonomy();
}

/** Cart summary for the cart page. Uncached: prices and stock must be live. */
export async function quoteCart(lines: { variantId: string; qty: number }[]) {
  if (!hasDatabase()) return mem.quoteCart(lines);
  const { quoteCartSummary } = await import("../checkout/service");
  return quoteCartSummary(getDb(), lines);
}
