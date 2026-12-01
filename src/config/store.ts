/**
 * Store configuration — the "custom" layer a store owner edits.
 * Core code never hard-codes product words, names or currencies; they come
 * from here, so any kind of store can rename them.
 */

export const store = {
  // Placeholder name: the BRD leaves the project/store name open (decision 9).
  name: "Kiosk",
  tagline: "Everyday clothing for men, women and juniors",
  supportEmail: "help@example.com",
  freeShippingOver: 3500, // in base-currency minor units (pence)
  flatShipping: 395,
  codMaxOrder: 15000,
  /** Order dates are shown in this zone everywhere (customer pages, emails, admin). */
  timeZone: "Europe/London",
};

export type CurrencyCode = "GBP" | "USD" | "PKR";

export const currencies: Record<CurrencyCode, { label: string; locale: string; rate: number }> = {
  // Base currency is GBP; rates are set manually by the admin (decision 8).
  GBP: { label: "£ GBP", locale: "en-GB", rate: 1 },
  USD: { label: "$ USD", locale: "en-US", rate: 1.27 },
  PKR: { label: "Rs PKR", locale: "en-PK", rate: 354 },
};

export const baseCurrency: CurrencyCode = "GBP";

const photo = (id: string) => `https://images.unsplash.com/photo-${id}`;

/**
 * Generic product attributes. The demo store uses them as "collection"
 * and "range"; another store can relabel them (e.g. pet type, life stage).
 * Field names in the data stay `audience` / `stages`.
 */
export const audiences = [
  { id: "men", label: "Men", single: "men", photo: photo("1516257984-b1b4d707412e") },
  { id: "women", label: "Women", single: "women", photo: photo("1587155471946-9e8d4d1132fa") },
  { id: "juniors", label: "Juniors", single: "juniors", photo: photo("1604303768345-038b79a8c47a") },
] as const;

export type AudienceId = (typeof audiences)[number]["id"];

export const stages = [
  { id: "new", label: "New in" },
  { id: "essentials", label: "Essentials" },
  { id: "limited", label: "Limited edition" },
] as const;

export type StageId = (typeof stages)[number]["id"];

export const categories = [
  { id: "tshirts", label: "T-Shirts", blurb: "Crew necks and everyday tees", photo: photo("1592994238317-fcf75c5466fd") },
  { id: "shirts", label: "Shirts & Polos", blurb: "Button-ups and polos", photo: photo("1621096029176-9dbb22a56808") },
  { id: "knitwear", label: "Hoodies & Knits", blurb: "Hoodies, sweatshirts and sweaters", photo: photo("1564557287817-3785e38ec1f5") },
  { id: "outerwear", label: "Jackets & Coats", blurb: "Denim, leather and wool", photo: photo("1555583743-991174c11425") },
  { id: "denim", label: "Jeans", blurb: "Straight, slim and relaxed fits", photo: photo("1475178626620-a4d074967452") },
  { id: "dresses", label: "Dresses", blurb: "Dresses and jumpsuits", photo: photo("1599662875272-64de8289f6d8") },
] as const;

export type CategoryId = (typeof categories)[number]["id"];
