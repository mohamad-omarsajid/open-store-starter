/**
 * Filter state <-> URL. Shared by server (to filter) and client (to build links),
 * so a filtered listing is always a shareable URL.
 */
import type { AudienceId, CategoryId, StageId } from "@/config/store";

export type SortKey = "popular" | "price-asc" | "price-desc" | "rating" | "new";

export type FilterState = {
  q?: string;
  /** collection id (kept as `pet` for the catalog contract; URL param is `collection`) */
  pet?: AudienceId;
  cat?: CategoryId;
  brands: string[];
  stages: StageId[];
  min?: number; // whole base-currency units (pounds)
  max?: number;
  rating?: number;
  stock: boolean;
  sale: boolean;
  /** only products marked Featured in the admin (optional for older callers) */
  featured?: boolean;
  sort: SortKey;
};

type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const list = (v: string | string[] | undefined) =>
  (one(v) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const num = (v: string | string[] | undefined) => {
  const n = Number(one(v));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const sorts: SortKey[] = ["popular", "price-asc", "price-desc", "rating", "new"];

export function parseFilters(sp: Params): FilterState {
  const sort = one(sp.sort) as SortKey | undefined;
  return {
    q: one(sp.q)?.trim().slice(0, 80) || undefined,
    pet: (one(sp.collection) as AudienceId) || undefined,
    cat: (one(sp.cat) as CategoryId) || undefined,
    brands: list(sp.brand),
    stages: list(sp.stage) as StageId[],
    min: num(sp.min),
    max: num(sp.max),
    rating: num(sp.rating),
    stock: one(sp.stock) === "1",
    sale: one(sp.sale) === "1",
    featured: one(sp.featured) === "1" || undefined,
    sort: sort && sorts.includes(sort) ? sort : "popular",
  };
}

export function toQuery(f: Partial<FilterState>): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.pet) p.set("collection", f.pet);
  if (f.cat) p.set("cat", f.cat);
  if (f.brands?.length) p.set("brand", f.brands.join(","));
  if (f.stages?.length) p.set("stage", f.stages.join(","));
  if (f.min) p.set("min", String(f.min));
  if (f.max) p.set("max", String(f.max));
  if (f.rating) p.set("rating", String(f.rating));
  if (f.stock) p.set("stock", "1");
  if (f.sale) p.set("sale", "1");
  if (f.featured) p.set("featured", "1");
  if (f.sort && f.sort !== "popular") p.set("sort", f.sort);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const emptyFilters: FilterState = {
  brands: [],
  stages: [],
  stock: false,
  sale: false,
  sort: "popular",
};
