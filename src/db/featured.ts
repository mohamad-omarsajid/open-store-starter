/**
 * Sample products marked "Featured" when the demo catalogue is loaded (a product in
 * src/data/seed.ts can override this with its own `featured: true/false`).
 * In a real store the admin ticks Featured on each product.
 */
export const DEFAULT_FEATURED_IDS = ["p5", "p8", "p14", "p17", "p19", "p24"];

export function isSeedFeatured(p: { id: string; featured?: boolean }) {
  return typeof p.featured === "boolean" ? p.featured : DEFAULT_FEATURED_IDS.includes(p.id);
}
