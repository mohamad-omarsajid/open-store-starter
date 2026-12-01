import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { siteDefaults, type SiteConfig } from "@/config/site";
import { store as storeDefaults } from "@/config/store";
import { getDb, hasDatabase } from "@/db";
import { getSetting } from "./settings";

export const SITE_TAG = "site";

/**
 * Storefront look and content for every page (header, theme, home sections, footer, SEO).
 * Cached ("use cache", tag "site"); saving in /admin expires it immediately.
 * Without DATABASE_URL it returns `siteDefaults`.
 */
export async function getSiteConfig(): Promise<SiteConfig> {
  "use cache";
  cacheLife("hours");
  cacheTag(SITE_TAG);
  if (!hasDatabase()) return siteDefaults;
  return getSetting(getDb(), "site");
}

export type StoreContact = { name: string; supportEmail: string; contactPhone: string; address: string; country: string };

/**
 * Store contact details from Settings → General (invoice, footer, privacy page).
 * Cached with the site config (tag "site"); saving settings expires it. No DB → src/config/store.ts defaults.
 */
export async function getStoreContact(): Promise<StoreContact> {
  "use cache";
  cacheLife("hours");
  cacheTag(SITE_TAG);
  if (!hasDatabase()) {
    return { name: siteDefaults.brand.name, supportEmail: storeDefaults.supportEmail, contactPhone: "", address: "", country: "GB" };
  }
  const s = await getSetting(getDb(), "store");
  return { name: s.name, supportEmail: s.supportEmail, contactPhone: s.contactPhone, address: s.address, country: s.country };
}

/** Maintenance message for the /maintenance page (cached with the site config). */
export async function getMaintenanceInfo(): Promise<{ enabled: boolean; message: string }> {
  "use cache";
  cacheLife("hours");
  cacheTag(SITE_TAG);
  if (!hasDatabase()) return { enabled: false, message: "" };
  return getSetting(getDb(), "maintenance");
}

/** Expire the cached site config now (used after admin saves). Safe outside a request. */
export function invalidateSite() {
  try {
    revalidateTag(SITE_TAG, { expire: 0 });
  } catch {
    /* not inside a Next.js request (scripts, tests) */
  }
}
