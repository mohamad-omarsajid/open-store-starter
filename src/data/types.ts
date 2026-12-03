import type { AudienceId, CategoryId, StageId } from "@/config/store";

export type ArtKind =
  | "bag"
  | "can"
  | "box"
  | "ball"
  | "bone"
  | "bed"
  | "bottle"
  | "tub"
  | "rope"
  | "wand";

export type ProductArtSpec = {
  kind: ArtKind;
  /** main pack colour */
  color: string;
  /** label / band colour */
  accent: string;
  /** soft panel colour behind the pack / photo */
  panel: string;
  /** Product photo URL. When set it is shown instead of the drawn packshot. */
  photo?: string;
  photoAlt?: string;
  /** second photo shown when hovering the product card (optional) */
  photo2?: string;
};

export type Variant = {
  id: string;
  label: string; // e.g. "2 kg", "Chicken", "Large"
  sku: string;
  price: number; // base currency minor units (pence)
  compareAt?: number; // original price when on sale
  stock: number;
  weightGrams: number;
};

export type Review = {
  id: string;
  author: string;
  rating: number;
  date: string;
  title: string;
  body: string;
  /** customer photos (from the database; the demo seed has none) */
  photos?: string[];
  /** the store's public reply */
  reply?: string | null;
  replyDate?: string | null;
  /** bought the product before reviewing */
  verified?: boolean;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: CategoryId;
  audience: AudienceId[];
  stages: StageId[];
  tags: string[];
  keywords: string[];
  summary: string;
  description: string;
  details: string[];
  rating: number;
  reviewCount: number;
  popularity: number;
  createdAt: string;
  art: ProductArtSpec;
  optionName: string; // "Size", "Flavour", "Weight"
  variants: Variant[];
  reviews: Review[];
};

/** What the browser is allowed to see about a product in lists. */
export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: CategoryId;
  rating: number;
  reviewCount: number;
  art: ProductArtSpec;
  fromPrice: number;
  compareAt?: number;
  totalStock: number;
  lowestStock: number;
  /** biggest discount across variants, in % */
  savePct: number;
  /** true when the cheapest variant carries that discount */
  saveOnAll: boolean;
  variantCount: number;
  defaultVariantId: string;
  /** Variants in order (max 12) for quick-add on cards; id = variant id. */
  options: { id: string; label: string; inStock: boolean }[];
  /** What the variants differ by: "Size", "Colour", "Volume"... ("Option" when not named). */
  optionName: string;
};
