import "server-only";
// In-memory catalogue used when DATABASE_URL is not set (demo mode). Same results shape as the Postgres path.
import { products } from "@/data/seed";
import { isSeedFeatured } from "@/db/featured";
import type { Product, ProductCardData } from "@/data/types";
import { audiences, categories, stages, store } from "@/config/store";
import type { FilterState } from "@/lib/filters";
import { toCard } from "./card";

/**
 * Catalog data layer. Pages only talk to these functions, so swapping the
 * seed array for Drizzle + Postgres later does not touch any page.
 */

// ---------- search-ready field (BRD: lowercased name, tags, keywords) ----------
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const catLabel = (id: string) => categories.find((c) => c.id === id)?.label ?? id;

const searchIndex = new Map(
  products.map((p) => [
    p.id,
    norm([p.name, p.brand, catLabel(p.category), ...p.tags, ...p.keywords, ...p.audience.map((a) => audiences.find((x) => x.id === a)?.label ?? a)].join(" ")),
  ]),
);

const vocabulary = Array.from(new Set(Array.from(searchIndex.values()).flatMap((s) => s.split(" ")))).filter((w) => w.length > 2);

function distance(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
      rowMin = Math.min(rowMin, prev[j]);
    }
    if (rowMin > limit) return limit + 1;
  }
  return prev[b.length];
}

/** Pulls "under 20", "below £15", "over 30", "10-20" out of a query. */
function parsePrice(q: string) {
  let rest = q;
  let min: number | undefined;
  let max: number | undefined;
  const under = rest.match(/\b(?:under|below|less than|<)\s*[£$]?\s*(\d+(?:\.\d+)?)/i);
  if (under) {
    max = Number(under[1]);
    rest = rest.replace(under[0], " ");
  }
  const over = rest.match(/\b(?:over|above|more than|>)\s*[£$]?\s*(\d+(?:\.\d+)?)/i);
  if (over) {
    min = Number(over[1]);
    rest = rest.replace(over[0], " ");
  }
  const range = rest.match(/[£$]?(\d+)\s*(?:-|to)\s*[£$]?(\d+)/i);
  if (range) {
    min = Number(range[1]);
    max = Number(range[2]);
    rest = rest.replace(range[0], " ");
  }
  return { text: norm(rest), min, max };
}

function tolerance(word: string) {
  return word.length >= 7 ? 2 : word.length >= 4 ? 1 : 0;
}

/** Expands each query word to the vocabulary words it could be (typos, prefixes). */
function expand(word: string): string[] {
  const t = tolerance(word);
  const hits = vocabulary.filter((w) => w.startsWith(word) || (t > 0 && distance(word, w, t) <= t));
  return hits.length ? hits : [word];
}

/**
 * Ranks one product for a query. `words[i][0]` is the word as typed; the rest are close
 * spellings from the vocabulary. Exact word matches beat prefix matches, which beat typo
 * matches, which beat substring matches; a name hit beats a tag/keyword hit.
 */
function textScore(p: Product, words: string[][]): number {
  const field = searchIndex.get(p.id)!;
  const name = norm(p.name);
  const nameTokens = new Set(name.split(" "));
  const fieldTokens = new Set(field.split(" "));
  let score = 0;
  for (const [typed, ...alts] of words) {
    let best = 0;
    if (nameTokens.has(typed)) best = 8;
    else if (fieldTokens.has(typed)) best = 7;
    else if ([...nameTokens].some((t) => t.startsWith(typed))) best = 5;
    else if ([...fieldTokens].some((t) => t.startsWith(typed))) best = 4;
    for (const w of alts) {
      if (nameTokens.has(w)) best = Math.max(best, 3);
      else if (fieldTokens.has(w)) best = Math.max(best, 2);
      else if (name.includes(w) || field.includes(w)) best = Math.max(best, 1);
    }
    if (best === 0 && (name.includes(typed) || field.includes(typed))) best = 1;
    if (best === 0) return 0; // every word must match something
    score += best;
  }
  return score;
}

const onSale = (p: Product) => p.variants.some((v) => v.compareAt && v.compareAt > v.price);
const minPrice = (p: Product) => Math.min(...p.variants.map((v) => v.price));

// ---------- queries ----------
export function listProducts(f: FilterState) {
  let min = f.min;
  let max = f.max;
  let words: string[][] = [];
  if (f.q) {
    const parsed = parsePrice(f.q);
    min = min ?? parsed.min;
    max = max ?? parsed.max;
    words = parsed.text ? parsed.text.split(" ").map((w) => [w, ...expand(w).filter((x) => x !== w)]) : [];
  }

  const scored = products
    .map((p) => ({ p, s: words.length ? textScore(p, words) : 1 }))
    .filter(({ p, s }) => {
      if (s === 0) return false;
      if (f.pet && !p.audience.includes(f.pet)) return false;
      if (f.cat && p.category !== f.cat) return false;
      if (f.brands.length && !f.brands.includes(p.brand)) return false;
      if (f.stages.length && !p.stages.some((s) => f.stages.includes(s))) return false;
      const price = minPrice(p) / 100;
      if (min && price < min) return false;
      if (max && price > max) return false;
      if (f.rating && p.rating < f.rating) return false;
      if (f.stock && !p.variants.some((v) => v.stock > 0)) return false;
      if (f.sale && !onSale(p)) return false;
      if (f.featured && !isSeedFeatured(p)) return false;
      return true;
    });

  const sorters: Record<FilterState["sort"], (a: Product, b: Product) => number> = {
    popular: (a, b) => b.popularity - a.popularity,
    "price-asc": (a, b) => minPrice(a) - minPrice(b),
    "price-desc": (a, b) => minPrice(b) - minPrice(a),
    rating: (a, b) => b.rating - a.rating,
    new: (a, b) => b.createdAt.localeCompare(a.createdAt),
  };
  scored.sort((a, b) => (words.length && f.sort === "popular" ? b.s - a.s || sorters.popular(a.p, b.p) : sorters[f.sort](a.p, b.p)));
  return scored.map(({ p }) => toCard(p));
}

export function countProducts(f: FilterState) {
  return listProducts(f).length;
}

export function getProduct(slug: string) {
  return products.find((p) => p.slug === slug);
}

export function allSlugs() {
  return products.map((p) => p.slug);
}

export function allBrands() {
  return Array.from(new Set(products.map((p) => p.brand))).sort();
}

export function popular(limit = 4) {
  return [...products]
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit)
    .map(toCard);
}

export function topForAudience(limit = 4) {
  return Object.fromEntries(
    audiences.map((a) => [
      a.id,
      products
        .filter((p) => p.audience.includes(a.id))
        .sort((x, y) => y.popularity - x.popularity)
        .slice(0, limit)
        .map(toCard),
    ]),
  ) as Record<(typeof audiences)[number]["id"], ProductCardData[]>;
}

export function featured(limit = 8) {
  return products
    .filter((p) => isSeedFeatured(p))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit)
    .map(toCard);
}

export function deals(limit = 4) {
  return products
    .filter(onSale)
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit)
    .map(toCard);
}

export function related(p: Product, limit = 4) {
  return products
    .filter((x) => x.id !== p.id && x.audience.some((a) => p.audience.includes(a)))
    .sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category) || b.popularity - a.popularity)
    .slice(0, limit)
    .map(toCard);
}

/** Close spellings for a no-results page. */
export function didYouMean(q: string) {
  const words = norm(q)
    .split(" ")
    .filter((w) => w.length > 3);
  const out = new Set<string>();
  for (const w of words) {
    const limit = w.length >= 7 ? 3 : 2;
    for (const v of vocabulary) {
      if (v !== w && v.length > 3 && distance(w, v, limit) <= limit) out.add(v);
      if (out.size >= 4) break;
    }
  }
  return Array.from(out).slice(0, 4);
}

export function suggest(q: string) {
  const results = listProducts({ q, brands: [], stages: [], stock: false, sale: false, sort: "popular" });
  const nq = norm(q);
  const brands = allBrands()
    .filter((b) => norm(b).includes(nq))
    .slice(0, 2);
  const cats = categories.filter((c) => norm(c.label).includes(nq)).slice(0, 2);
  return {
    products: results.slice(0, 5).map(({ slug, name, brand, art, fromPrice }) => ({ slug, name, brand, art, fromPrice })),
    total: results.length,
    brands,
    categories: cats.map((c) => ({ id: c.id, label: c.label })),
  };
}

// ---------- cart pricing: the server decides ----------
export type QuoteLine = { variantId: string; qty: number };

export function quoteCart(lines: QuoteLine[]) {
  const out = [];
  let subtotal = 0;
  let weight = 0;
  for (const line of lines.slice(0, 50)) {
    const qty = Math.max(1, Math.min(20, Math.floor(Number(line.qty) || 1)));
    const product = products.find((p) => p.variants.some((v) => v.id === line.variantId));
    const variant = product?.variants.find((v) => v.id === line.variantId);
    if (!product || !variant) {
      out.push({ variantId: line.variantId, available: false as const });
      continue;
    }
    const allowed = Math.min(qty, variant.stock);
    const available = allowed > 0;
    if (available) {
      subtotal += variant.price * allowed;
      weight += variant.weightGrams * allowed;
    }
    out.push({
      variantId: variant.id,
      available,
      qty: allowed,
      requested: qty,
      unitPrice: variant.price,
      compareAt: variant.compareAt,
      lineTotal: variant.price * allowed,
      stock: variant.stock,
      product: { slug: product.slug, name: product.name, brand: product.brand, art: product.art, optionName: product.optionName },
      variantLabel: variant.label,
    });
  }
  const shipping = subtotal === 0 || subtotal >= store.freeShippingOver ? 0 : store.flatShipping;
  return { lines: out, subtotal, shipping, total: subtotal + shipping, weightGrams: weight };
}

export type CartQuote = ReturnType<typeof quoteCart>;

export function getProductsByIds(ids: string[]) {
  return products.filter((p) => ids.includes(p.id)).map(toCard);
}

export function getTaxonomy() {
  return {
    categories: categories.map((c) => ({
      id: c.id,
      label: c.label,
      blurb: c.blurb,
      photo: "photo" in c ? (c.photo as string) : null,
      seoTitle: null as string | null,
      seoDescription: null as string | null,
      seoKeywords: null as string | null,
    })),
    attributes: [
      {
        key: "audience",
        label: "Department",
        values: audiences.map((a) => ({ id: a.id, label: a.label, single: a.single, photo: "photo" in a ? (a.photo as string) : null })),
      },
      { key: "stage", label: "Range", values: stages.map((s) => ({ id: s.id, label: s.label, single: null, photo: null })) },
    ],
  };
}

export function relatedById(id: string, limit = 4) {
  const p = products.find((x) => x.id === id);
  return p ? related(p, limit) : [];
}
