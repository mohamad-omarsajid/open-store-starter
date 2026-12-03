import type { Product, ProductCardData } from "@/data/types";

/** What the browser may see about a product in a list. Pure: same result in the seed and Postgres paths. */
export function toCard(p: Product): ProductCardData {
  const variants = p.variants.length ? p.variants : [{ id: "", label: "", sku: "", price: 0, stock: 0, weightGrams: 0 }];
  const prices = variants.map((v) => v.price);
  const cheapest = variants.reduce((a, b) => (b.price < a.price ? b : a));
  const firstInStock = variants.find((v) => v.stock > 0) ?? variants[0];
  const savePct = Math.max(0, ...variants.map((v) => (v.compareAt && v.compareAt > v.price ? Math.round((1 - v.price / v.compareAt) * 100) : 0)));
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    rating: p.rating,
    reviewCount: p.reviewCount,
    art: p.art,
    fromPrice: Math.min(...prices),
    compareAt: cheapest.compareAt,
    totalStock: variants.reduce((n, v) => n + v.stock, 0),
    // the low-stock badge follows the variant the shopper lands on
    lowestStock: firstInStock.stock,
    savePct,
    saveOnAll: Boolean(cheapest.compareAt && cheapest.compareAt > cheapest.price),
    variantCount: p.variants.length,
    defaultVariantId: firstInStock.id,
    options: p.variants.slice(0, 12).map((v) => ({ id: v.id, label: v.label, inStock: v.stock > 0 })),
    optionName: p.optionName || "Option",
  };
}
