import { eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/types";
import { settings } from "@/db/schema";
import { siteSettingSchema } from "./site-schema";

/**
 * Store settings live in the `settings` table as one JSON value per key.
 * Each key has a Zod schema with defaults, so a missing or partial row is
 * always read back as a complete, valid object.
 */

const currencyCode = z.string().regex(/^[A-Z]{3}$/);

export const settingSchemas = {
  store: z.object({
    name: z.string().min(1).max(80).default("My Store"),
    tagline: z.string().max(200).default(""),
    logoUrl: z.string().url().nullable().default(null),
    supportEmail: z.string().email().default("help@example.com"),
    contactPhone: z.string().max(40).default(""),
    address: z.string().max(400).default(""),
    country: z.string().length(2).default("GB"),
  }),
  currency: z.object({
    base: currencyCode.default("GBP"),
    /** Manual exchange rates from the base currency (decision 8). */
    currencies: z
      .record(currencyCode, z.object({ label: z.string(), locale: z.string(), rate: z.number().positive() }))
      .default({ GBP: { label: "£ GBP", locale: "en-GB", rate: 1 } }),
  }),
  tax: z.object({
    enabled: z.boolean().default(true),
    /** true: catalogue prices already include tax (UK style). false: tax is added at checkout. */
    pricesIncludeTax: z.boolean().default(true),
    /** Tax shipping as well as goods. */
    taxShipping: z.boolean().default(true),
  }),
  inventory: z.object({
    defaultLowStockThreshold: z.number().int().min(0).default(5),
    /** Max units of one variant per order line. */
    maxQtyPerLine: z.number().int().min(1).max(999).default(20),
  }),
  orders: z.object({
    /** Prefix for human order numbers. */
    numberPrefix: z
      .string()
      .regex(/^[A-Z0-9-]{0,8}$/)
      .default("ORD-"),
    /** Unpaid online orders are cancelled (stock released) after this many minutes. */
    pendingPaymentTtlMinutes: z
      .number()
      .int()
      .min(5)
      .max(7 * 24 * 60)
      .default(60),
  }),
  security: z.object({
    /** Admin authenticator-app check. Optional extra (off by default); the admin password is the main lock. */
    adminTotpRequired: z.boolean().default(false),
    /** Minutes a 2FA check counts as "fresh" for sensitive actions. */
    stepUpFreshMinutes: z.number().int().min(1).max(60).default(10),
  }),
  reviews: z.object({
    /** Hold new reviews until the admin approves them. */
    requireApproval: z.boolean().default(false),
  }),
  maintenance: z.object({
    enabled: z.boolean().default(false),
    message: z.string().max(400).default("We're making some improvements. Please check back soon."),
  }),
  /** Storefront look and content (src/config/site.ts). Missing keys fall back to siteDefaults. */
  site: siteSettingSchema,
  emailTemplates: z.object({
    /** Subject/intro per order status. {{number}}, {{name}}, {{store}}, {{status}} are replaced. */
    statusSubject: z.string().max(200).default("Your {{store}} order {{number}}: {{status}}"),
    statusIntro: z.record(z.string(), z.string().max(1000)).default({}),
    footer: z.string().max(1000).default(""),
  }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type Settings<K extends SettingKey> = z.output<(typeof settingSchemas)[K]>;

export function parseSetting<K extends SettingKey>(key: K, value: unknown): Settings<K> {
  const schema = settingSchemas[key];
  const parsed = schema.safeParse(value ?? {});
  if (parsed.success) return parsed.data as Settings<K>;
  // Stored value is invalid (edited by hand?): fall back to defaults rather than crash checkout.
  return schema.parse({}) as Settings<K>;
}

export async function getSetting<K extends SettingKey>(db: DB, key: K): Promise<Settings<K>> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, key) });
  return parseSetting(key, row?.value);
}

export async function getSettings<K extends SettingKey>(db: DB, keys: K[]): Promise<{ [P in K]: Settings<P> }> {
  const all = await db.select().from(settings);
  const out = {} as { [P in K]: Settings<P> };
  for (const k of keys) {
    out[k] = parseSetting(k, all.find((r) => r.key === k)?.value) as Settings<typeof k>;
  }
  return out;
}

/** Validates a partial update against the key's schema, merges and saves. */
export async function updateSetting<K extends SettingKey>(db: DB, key: K, patch: unknown): Promise<Settings<K>> {
  const current = await getSetting(db, key);
  let merged = settingSchemas[key].parse({ ...current, ...(patch as object) }) as Settings<K>;
  // One store name: site.brand.name and store.name are kept equal whichever is saved,
  // and a rename also updates the old name inside the SEO titles.
  if (key === "site") {
    const before = current as Settings<"site">;
    const site = merged as Settings<"site">;
    if (before.brand.name !== site.brand.name) merged = renameInSeo(site, before.brand.name, site.brand.name) as Settings<K>;
    await save(db, key, merged);
    const name = (merged as Settings<"site">).brand.name;
    const store = await getSetting(db, "store");
    if (store.name !== name) await save(db, "store", { ...store, name });
  } else if (key === "store") {
    await save(db, key, merged);
    const name = (merged as Settings<"store">).name;
    const site = await getSetting(db, "site");
    if (site.brand.name !== name) await save(db, "site", renameInSeo({ ...site, brand: { ...site.brand, name } }, site.brand.name, name));
  } else {
    await save(db, key, merged);
  }
  return merged;
}

/** Replaces the old store name in the home page title (whole word, case-sensitive) when the store is renamed. */
export function renameInSeo(site: Settings<"site">, from: string, to: string): Settings<"site"> {
  if (!from || from === to) return site;
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Whole word only, and never inside a {placeholder} such as {store} or {page}.
  const re = new RegExp(`(?<![\\p{L}\\p{N}{])${escaped}(?![\\p{L}\\p{N}}])`, "gu");
  const swap = (v: string) => v.replace(re, () => to);
  return { ...site, seo: { ...site.seo, homeTitle: swap(site.seo.homeTitle) } };
}

async function save(db: DB, key: SettingKey, value: unknown) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}
