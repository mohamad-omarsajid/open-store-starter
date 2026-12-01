import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as q from "../catalog/queries";
import { emptyFilters } from "@/lib/filters";
import { products as seed } from "@/data/seed";
import { toCard } from "../catalog/card";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

const f = (over: Partial<typeof emptyFilters> = {}) => ({ ...emptyFilters, ...over });

describe("catalog on Postgres", () => {
  it("lists every seeded product, cards identical to the seed path", async () => {
    const list = await q.listProducts(db, f());
    expect(list.length).toBe(seed.length);
    const first = list[0];
    const fromSeed = toCard(seed.find((p) => p.id === first.id)!);
    expect(first).toEqual(fromSeed);
  });

  it("getProduct returns variants, attributes and approved reviews", async () => {
    const withReviews = seed.find((p) => p.reviews.length > 0)!;
    const p = await q.getProduct(db, withReviews.slug);
    expect(p?.variants.map((v) => v.id)).toEqual(withReviews.variants.map((v) => v.id));
    expect(p?.audience).toEqual(withReviews.audience);
    expect(p?.stages).toEqual(withReviews.stages);
    expect(p?.reviews.length).toBe(withReviews.reviews.length);
    expect(await q.getProduct(db, "no-such-product")).toBeUndefined();
  });

  it("filters by category, collection, stage, brand, price, stock and sale", async () => {
    const cat = seed[0].category;
    expect((await q.listProducts(db, f({ cat }))).every((c) => c.category === cat)).toBe(true);
    const pet = seed[0].audience[0];
    const byPet = await q.listProducts(db, f({ pet }));
    expect(byPet.length).toBe(seed.filter((p) => p.audience.includes(pet)).length);
    const brand = seed[0].brand;
    expect((await q.listProducts(db, f({ brands: [brand] }))).every((c) => c.brand === brand)).toBe(true);
    const cheap = await q.listProducts(db, f({ max: 30 }));
    expect(cheap.every((c) => c.fromPrice <= 3000)).toBe(true);
    const sale = await q.listProducts(db, f({ sale: true }));
    expect(sale.every((c) => c.savePct > 0)).toBe(true);
    const sorted = await q.listProducts(db, f({ sort: "price-asc" }));
    expect(sorted.map((c) => c.fromPrice)).toEqual([...sorted.map((c) => c.fromPrice)].sort((a, b) => a - b));
  });

  it("full-text search matches name, tags and keywords, with prefixes", async () => {
    const hits = await q.listProducts(db, f({ q: "hoodie" }));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].name.toLowerCase()).toContain("hoodie");
    const prefix = await q.listProducts(db, f({ q: "hood" }));
    expect(prefix.length).toBe(hits.length);
  });

  it("tolerates typos", async () => {
    const hits = await q.listProducts(db, f({ q: "hodie" }));
    expect(hits.some((c) => c.name.toLowerCase().includes("hoodie"))).toBe(true);
    expect(await q.didYouMean(db, "hodie")).toContain("hoodie");
  });

  it("reads a price range out of the query", async () => {
    const hits = await q.listProducts(db, f({ q: "tee under 20" }));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((c) => c.fromPrice <= 2000)).toBe(true);
  });

  it("suggest, popular, deals, related and taxonomy", async () => {
    const s = await q.suggest(db, "hood");
    expect(s.products.length).toBeGreaterThan(0);
    expect((await q.popular(db, 3)).length).toBe(3);
    expect((await q.deals(db, 50)).every((c) => c.savePct > 0)).toBe(true);
    const p = (await q.getProduct(db, seed[0].slug))!;
    const rel = await q.related(db, p, 4);
    expect(rel.find((c) => c.id === p.id)).toBeUndefined();
    const top = await q.topForAudience(db, 2);
    expect(Object.keys(top).length).toBeGreaterThan(0);
    const tax = await q.getTaxonomy(db);
    expect(tax.attributes.map((a) => a.key)).toEqual(["audience", "stage"]);
    expect((await q.allBrands(db)).length).toBeGreaterThan(1);
    expect((await q.allSlugs(db)).length).toBe(seed.length);
  });
});

describe("search ranking: exact words first", () => {
  const top = (cards: { category: string }[], n: number) => cards.slice(0, n).map((c) => c.category);
  const tees = seed.filter((p) => p.keywords.includes("tshirt")).length;

  it("Postgres: an exact keyword beats typo/substring matches", async () => {
    const hits = await q.listProducts(db, f({ q: "tshirt" }));
    expect(tees).toBeGreaterThan(0);
    expect(top(hits, tees).every((c) => c === "tshirts")).toBe(true);
    const tee = await q.listProducts(db, f({ q: "tee" }));
    expect(tee.length).toBe(seed.filter((p) => p.keywords.includes("tee") || p.tags.includes("tee") || /\btee\b/i.test(p.name)).length);
  });

  it("no-database path ranks the same way", async () => {
    const mem = await import("../catalog/memory");
    const hits = mem.listProducts(f({ q: "tshirt" }));
    expect(top(hits, tees).every((c) => c === "tshirts")).toBe(true);
  });
});

describe("featured products", () => {
  it("Postgres and no-database paths agree; ?featured=1 filters; admin can toggle", async () => {
    const { DEFAULT_FEATURED_IDS } = await import("@/db/featured");
    const mem = await import("../catalog/memory");
    const pgList = await q.featured(db, 20);
    expect(pgList.map((c) => c.id).sort()).toEqual([...DEFAULT_FEATURED_IDS].sort());
    expect(mem.featured(20).map((c) => c.id)).toEqual(pgList.map((c) => c.id)); // same popularity order
    expect((await q.listProducts(db, f({ featured: true }))).length).toBe(DEFAULT_FEATURED_IDS.length);
    expect(mem.listProducts(f({ featured: true })).length).toBe(DEFAULT_FEATURED_IDS.length);
    expect((await q.getProduct(db, seed.find((p) => p.id === DEFAULT_FEATURED_IDS[0])!.slug))!).toMatchObject({ featured: true, seo: { title: null } });

    const { updateProduct, productPatch } = await import("../admin/products");
    await updateProduct(db, "p1", productPatch.parse({ featured: true, seoKeywords: "tee, crew neck" }), null);
    expect((await q.featured(db, 20)).map((c) => c.id)).toContain("p1");
    expect((await q.getProduct(db, seed.find((p) => p.id === "p1")!.slug))!.seo.keywords).toBe("tee, crew neck");
    await updateProduct(db, "p1", productPatch.parse({ featured: false }), null);
    expect((await q.featured(db, 20)).map((c) => c.id)).not.toContain("p1");
  });
});

describe("quick-add options and second photo", () => {
  it("cards carry variant options (≤12, in order, stock flag) on both paths; photo2 passes through", async () => {
    const mem = await import("../catalog/memory");
    const p = seed.find((x) => x.variants.length > 1 && x.variants.some((v) => v.stock === 0))!;
    const pgCard = (await q.getProductsByIds(db, [p.id]))[0];
    expect(pgCard.options).toEqual(p.variants.slice(0, 12).map((v) => ({ id: v.id, label: v.label, inStock: v.stock > 0 })));
    expect(mem.getProductsByIds([p.id])[0].options).toEqual(pgCard.options);

    const { updateProduct, productPatch } = await import("../admin/products");
    const art = { ...(p.art as object), photo2: "/uploads/" + "b".repeat(32) + ".jpg" };
    await updateProduct(db, p.id, productPatch.parse({ art }), null);
    expect((await q.getProductsByIds(db, [p.id]))[0].art.photo2).toBe(art.photo2);
    expect((await q.getProduct(db, p.slug))!.art.photo2).toBe(art.photo2);
    expect(() => productPatch.parse({ art: { ...art, photo2: "javascript:alert(1)" } })).toThrow();
  });
});
