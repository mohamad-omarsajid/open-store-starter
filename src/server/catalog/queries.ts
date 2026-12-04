/**
 * Catalog reads from Postgres. Plain functions taking a db, so they can be
 * tested and cached by the thin wrappers in src/lib/catalog.ts.
 *
 * Search = Postgres full-text search on the search-ready field, with typo
 * tolerance from pg_trgm against the `search_terms` vocabulary, and price
 * ranges parsed out of the query ("under 20").
 */
import { sql, type SQL } from "drizzle-orm";
import type { DB } from "@/db/types";
import { rows, rowsOf } from "@/db/types";
import type { Product, ProductArtSpec, ProductCardData, Review, Variant } from "@/data/types";
import type { FilterState } from "@/lib/filters";
import { normalize, parsePriceQuery, tsWords } from "../search/text";
import { toCard } from "./card";

type Row = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category_id: string | null;
  summary: string;
  description: string;
  details: string[];
  tags: string[];
  keywords: string[];
  option_name: string;
  art: ProductArtSpec | null;
  rating_avg: number;
  review_count: number;
  popularity: number;
  created_at: Date | string;
  variants: Variant[] | null;
  audience: string[] | null;
  stages: string[] | null;
  featured: boolean;
  seo_title: string | null;
  seo_description: string | null;
  seo_keywords: string | null;
  rank?: number;
};

/** Product as pages get it: the Product shape plus the Featured flag and SEO fields. */
export type StoreProduct = Product & { featured: boolean; seo: { title: string | null; description: string | null; keywords: string | null } };

const fallbackArt: ProductArtSpec = { kind: "box", color: "#0E1F1A", accent: "#FF6B3D", panel: "#E3E7E2" };

function toProduct(r: Row, reviews: Review[] = []): StoreProduct {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    brand: r.brand,
    category: (r.category_id ?? "") as Product["category"],
    audience: (r.audience ?? []) as Product["audience"],
    stages: (r.stages ?? []) as Product["stages"],
    tags: r.tags ?? [],
    keywords: r.keywords ?? [],
    summary: r.summary,
    description: r.description,
    details: r.details ?? [],
    rating: Math.round(Number(r.rating_avg) * 10) / 10,
    reviewCount: r.review_count,
    popularity: r.popularity,
    createdAt: new Date(r.created_at).toISOString().slice(0, 10),
    art: r.art ?? fallbackArt,
    optionName: r.option_name,
    variants: (r.variants ?? []).map((v) => ({ ...v, compareAt: v.compareAt ?? undefined })),
    reviews,
    featured: Boolean(r.featured),
    seo: { title: r.seo_title, description: r.seo_description, keywords: r.seo_keywords },
  };
}

/**
 * One query shape for every product read: product + live variants + attribute slugs.
 * Variants and attributes are gathered per product (lateral joins on indexed product_id),
 * so reading one product or a short list never aggregates the whole catalogue.
 * lean: only what filters and counting need (no variant list), for result counts.
 */
function productQuery(opts: { where?: SQL[]; rank?: SQL; orderBy?: SQL; limit?: number; lean?: boolean } = {}) {
  const where = [sql`p.status = 'active'`, sql`v.variants is not null`, ...(opts.where ?? [])];
  const joins = sql`
    from products p
    left join lateral (
      select
        min(price) as min_price,
        sum(stock)::int as total_stock,
        bool_or(compare_at is not null and compare_at > price) as on_sale,
        ${
          opts.lean
            ? sql`case when count(*) > 0 then 1 end`
            : sql`json_agg(json_build_object(
          'id', id, 'label', label, 'sku', sku, 'price', price, 'compareAt', compare_at,
          'stock', stock, 'weightGrams', weight_grams
        ) order by sort, id)`
        } as variants
      from variants where product_id = p.id and archived = false
    ) v on true
    left join lateral (
      select
        array_agg(av.slug order by av.sort) filter (where av.attribute_id = 'audience') as audience,
        array_agg(av.slug order by av.sort) filter (where av.attribute_id = 'stage') as stages
      from product_attribute_values pav join attribute_values av on av.id = pav.value_id
      where pav.product_id = p.id
    ) a on true
    where ${sql.join(where, sql` and `)}`;
  if (opts.lean) return sql`select count(*)::int as n ${joins}`;
  return sql`
    select p.id, p.slug, p.name, p.brand, p.category_id, p.summary, p.description, p.details, p.tags, p.keywords,
      p.option_name, p.art, p.rating_avg, p.review_count, p.popularity, p.created_at,
      p.featured, p.seo_title, p.seo_description, p.seo_keywords,
      v.variants, a.audience, a.stages, v.min_price, v.total_stock, v.on_sale
      ${opts.rank ? sql`, ${opts.rank} as rank` : sql``}
    ${joins}
    order by ${opts.orderBy ?? sql`p.popularity desc, p.id`}
    ${opts.limit ? sql`limit ${opts.limit}` : sql``}
  `;
}

async function cards(db: DB, q: SQL): Promise<ProductCardData[]> {
  return rows<Row>(await db.execute(q)).map((r) => toCard(toProduct(r)));
}

/** Expands each query word to itself (as a prefix) plus close spellings from the vocabulary. */
async function expandWords(db: DB, words: string[]): Promise<string[][]> {
  // Every word looked up at once.
  return Promise.all(
    words.map(async (w) => {
      const alts = new Set([w]);
      if (w.length >= 4) {
        const close = await rowsOf<{ word: string }>(
          db.execute(sql`
            select word from search_terms
            where word % ${w} and similarity(word, ${w}) >= ${w.length >= 7 ? 0.3 : 0.35}
            order by similarity(word, ${w}) desc, ndoc desc limit 5`),
        );
        close.forEach((c) => alts.add(c.word));
      }
      return Array.from(alts);
    }),
  );
}

const tsTerm = (w: string, prefix: boolean) => `${w.replace(/[^\p{L}\p{N}]/gu, "")}${prefix ? ":*" : ""}`;

function toTsQuery(groups: string[][]) {
  return groups.map((alts) => `(${alts.map((a, i) => tsTerm(a, i === 0)).join(" | ")})`).join(" & ");
}

async function buildWhere(db: DB, f: FilterState) {
  const where: SQL[] = [];
  let min = f.min;
  let max = f.max;
  let rank: SQL | undefined;
  let text = "";
  if (f.q) {
    const parsed = parsePriceQuery(f.q);
    min = min ?? parsed.min;
    max = max ?? parsed.max;
    text = parsed.text;
  }
  const words = tsWords(text);
  if (words.length) {
    const groups = await expandWords(db, words);
    const tsq = toTsQuery(groups);
    where.push(sql`p.search_vector @@ to_tsquery('simple', ${tsq})`);
    // Per typed word: exact word (+4, +2 more if it's in the name) beats a prefix match (+1),
    // which beats a typo match (only the small ts_rank). Popularity breaks ties.
    const boosts = words.map(
      (w) => sql`(case when p.search_vector @@ to_tsquery('simple', ${w}) then 4 else 0 end
        + case when to_tsvector('simple', lower(p.name)) @@ to_tsquery('simple', ${w}) then 2 else 0 end
        + case when p.search_vector @@ to_tsquery('simple', ${`${w}:*`}) then 1 else 0 end)`,
    );
    rank = sql`ts_rank(p.search_vector, to_tsquery('simple', ${tsq})) + ${sql.join(boosts, sql` + `)}`;
  }
  if (f.pet) where.push(sql`${f.pet} = any(a.audience)`);
  if (f.cat) where.push(sql`p.category_id = ${f.cat}`);
  if (f.brands.length)
    where.push(
      sql`p.brand in (${sql.join(
        f.brands.map((b) => sql`${b}`),
        sql`, `,
      )})`,
    );
  if (f.stages.length)
    where.push(
      sql`a.stages && array[${sql.join(
        f.stages.map((x) => sql`${x}`),
        sql`, `,
      )}]::text[]`,
    );
  if (min) where.push(sql`v.min_price >= ${Math.round(min * 100)}`);
  if (max) where.push(sql`v.min_price <= ${Math.round(max * 100)}`);
  if (f.rating) where.push(sql`p.rating_avg >= ${f.rating}`);
  if (f.stock) where.push(sql`v.total_stock > 0`);
  if (f.sale) where.push(sql`v.on_sale`);
  if (f.featured) where.push(sql`p.featured`);
  return { where, rank, text };
}

function orderFor(f: FilterState, rank?: SQL): SQL {
  switch (f.sort) {
    case "price-asc":
      return sql`v.min_price asc, p.id`;
    case "price-desc":
      return sql`v.min_price desc, p.id`;
    case "rating":
      return sql`p.rating_avg desc, p.review_count desc, p.id`;
    case "new":
      return sql`p.created_at desc, p.id`;
    default:
      return rank ? sql`rank desc, p.popularity desc, p.id` : sql`p.popularity desc, p.id`;
  }
}

export async function listProducts(db: DB, f: FilterState, limit = 200): Promise<ProductCardData[]> {
  const { where, rank, text } = await buildWhere(db, f);
  const result = await cards(db, productQuery({ where, rank, orderBy: orderFor(f, rank), limit }));
  if (result.length || !text) return result;
  // Nothing matched word by word: fall back to fuzzy similarity on the whole field.
  const fuzzy = await buildWhere(db, { ...f, q: undefined });
  fuzzy.where.push(sql`word_similarity(${text}, p.search_text) >= 0.45`);
  return cards(
    db,
    productQuery({
      where: fuzzy.where,
      rank: sql`word_similarity(${text}, p.search_text)`,
      orderBy: f.sort === "popular" ? sql`rank desc, p.popularity desc` : orderFor(f),
      limit,
    }),
  );
}

/** How many products match (same rules as listProducts, but counted in the database). */
export async function countProducts(db: DB, f: FilterState) {
  const countOf = async (where: SQL[]) => rows<{ n: number }>(await db.execute(productQuery({ where, lean: true })))[0]?.n ?? 0;
  const { where, text } = await buildWhere(db, f);
  const n = await countOf(where);
  if (n || !text) return n;
  const fuzzy = await buildWhere(db, { ...f, q: undefined });
  fuzzy.where.push(sql`word_similarity(${text}, p.search_text) >= 0.45`);
  return countOf(fuzzy.where);
}

export async function getProduct(db: DB, slug: string): Promise<StoreProduct | undefined> {
  const [r] = rows<Row>(await db.execute(productQuery({ where: [sql`p.slug = ${slug}`], limit: 1 })));
  if (!r) return undefined;
  const reviewRows = rows<{
    id: string;
    author_name: string;
    rating: number;
    created_at: Date | string;
    title: string;
    body: string;
    photos: string[] | null;
    admin_reply: string | null;
    admin_reply_at: Date | string | null;
    verified: boolean;
  }>(
    await db.execute(sql`
      select id, author_name, rating, created_at, title, body, photos, admin_reply, admin_reply_at,
        (order_id is not null) as verified
      from reviews
      where product_id = ${r.id} and status = 'approved'
      order by created_at desc limit 50`),
  );
  const reviews: StoreReview[] = reviewRows.map((x) => ({
    id: x.id,
    author: x.author_name,
    rating: x.rating,
    date: new Date(x.created_at).toISOString().slice(0, 10),
    title: x.title,
    body: x.body,
    photos: x.photos ?? [],
    reply: x.admin_reply,
    replyDate: x.admin_reply_at ? new Date(x.admin_reply_at).toISOString().slice(0, 10) : null,
    verified: Boolean(x.verified),
  }));
  return toProduct(r, reviews);
}

/** A review as the product page gets it: the Review fields plus photos, the store reply and the verified-buyer flag. */
export type StoreReview = Review & { photos: string[]; reply: string | null; replyDate: string | null; verified: boolean };

export async function getProductsByIds(db: DB, ids: string[]): Promise<ProductCardData[]> {
  const unique = Array.from(new Set(ids)).slice(0, 100);
  if (!unique.length) return [];
  return cards(
    db,
    productQuery({
      where: [
        sql`p.id in (${sql.join(
          unique.map((i) => sql`${i}`),
          sql`, `,
        )})`,
      ],
    }),
  );
}

export async function allSlugs(db: DB) {
  return rows<{ slug: string }>(await db.execute(sql`select slug from products where status = 'active' order by slug`)).map((r) => r.slug);
}

export async function allBrands(db: DB) {
  return rows<{ brand: string }>(await db.execute(sql`select distinct brand from products where status = 'active' and brand <> '' order by brand`)).map(
    (r) => r.brand,
  );
}

export async function popular(db: DB, limit = 4) {
  return cards(db, productQuery({ limit }));
}

/** Products the admin marked Featured, most popular first. */
export async function featured(db: DB, limit = 8) {
  return cards(db, productQuery({ where: [sql`p.featured`], limit }));
}

export async function deals(db: DB, limit = 4) {
  return cards(db, productQuery({ where: [sql`v.on_sale`], limit }));
}

export async function topForAudience(db: DB, limit = 4): Promise<Record<string, ProductCardData[]>> {
  const values = rows<{ slug: string }>(await db.execute(sql`select slug from attribute_values where attribute_id = 'audience' order by sort`));
  const lists = await Promise.all(values.map(({ slug }) => cards(db, productQuery({ where: [sql`${slug} = any(a.audience)`], limit }))));
  return Object.fromEntries(values.map(({ slug }, i) => [slug, lists[i]]));
}

export async function related(db: DB, p: Pick<Product, "id" | "audience" | "category">, limit = 4) {
  const audience = p.audience.length ? p.audience : ["__none__"];
  return cards(
    db,
    productQuery({
      where: [
        sql`p.id <> ${p.id}`,
        sql`(a.audience && array[${sql.join(
          audience.map((x) => sql`${x}`),
          sql`, `,
        )}]::text[] or p.category_id = ${p.category})`,
      ],
      orderBy: sql`(p.category_id = ${p.category}) desc, p.popularity desc, p.id`,
      limit,
    }),
  );
}

/** Close spellings for the no-results page ("hodie" -> "hoodie"). */
export async function didYouMean(db: DB, q: string): Promise<string[]> {
  const words = normalize(parsePriceQuery(q).text)
    .split(" ")
    .filter((w) => w.length > 3)
    .slice(0, 5);
  // All words at once (the vocabulary is small, so a plain similarity filter is fine).
  const lists = await Promise.all(
    words.map((w) =>
      rowsOf<{ word: string }>(
        db.execute(sql`
          select word from search_terms where word <> ${w} and similarity(word, ${w}) >= 0.25
          order by similarity(word, ${w}) desc, ndoc desc limit 3`),
      ),
    ),
  );
  const out = new Set<string>();
  for (const close of lists) {
    close.forEach((c) => out.add(c.word));
    if (out.size >= 4) break;
  }
  return Array.from(out).slice(0, 4);
}

export async function suggest(db: DB, q: string) {
  const results = await listProducts(db, { q, brands: [], stages: [], stock: false, sale: false, sort: "popular" }, 50);
  const nq = normalize(q);
  const like = `%${nq}%`;
  const [brands, cats] = await Promise.all([
    rowsOf<{ brand: string }>(
      db.execute(sql`select distinct brand from products where status = 'active' and lower(brand) like ${like} order by brand limit 2`),
    ),
    rowsOf<{ id: string; label: string }>(db.execute(sql`select id, label from categories where lower(label) like ${like} order by sort limit 2`)),
  ]);
  return {
    products: results.slice(0, 5).map(({ slug, name, brand, art, fromPrice }) => ({ slug, name, brand, art, fromPrice })),
    total: results.length,
    brands: brands.map((b) => b.brand),
    categories: cats.map((c) => ({ id: c.id, label: c.label })),
  };
}

/** Categories and generic attributes with their (renamable) labels, for filters and menus. */
export async function getTaxonomy(db: DB) {
  const [cats, attrs, values] = await Promise.all([
    rowsOf<{
      id: string;
      label: string;
      blurb: string;
      photo: string | null;
      seoTitle: string | null;
      seoDescription: string | null;
      seoKeywords: string | null;
    }>(
      db.execute(
        sql`select id, label, blurb, photo, seo_title as "seoTitle", seo_description as "seoDescription", seo_keywords as "seoKeywords" from categories order by sort, label`,
      ),
    ),
    rowsOf<{ id: string; key: string; label: string }>(db.execute(sql`select id, key, label from attributes order by sort`)),
    rowsOf<{ attribute_id: string; slug: string; label: string; single: string | null; photo: string | null }>(
      db.execute(sql`select attribute_id, slug, label, single, photo from attribute_values order by sort`),
    ),
  ]);
  return {
    categories: cats,
    attributes: attrs.map((a) => ({
      key: a.key,
      label: a.label,
      values: values.filter((v) => v.attribute_id === a.id).map(({ slug, label, single, photo }) => ({ id: slug, label, single, photo })),
    })),
  };
}
