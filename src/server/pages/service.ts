import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { conflict, notFound } from "../errors";

/**
 * Store-owner pages (About us, Delivery & returns, FAQ...).
 * The body is plain text: paragraphs separated by a blank line. No HTML or markdown
 * is stored or shown, so a page can never inject markup into the shop.
 */

/** Pages live at /pages/<slug> (src/app/(store)/pages/[slug]). */
export const PAGE_PATH_PREFIX = "/pages";
export const pageHref = (slug: string) => `${PAGE_PATH_PREFIX}/${slug}`;

/** Paths the app already uses; a page can't take them (kept so pages could later live at /<slug>). */
export const RESERVED_SLUGS = [
  "shop",
  "product",
  "cart",
  "checkout",
  "account",
  "admin",
  "api",
  "signin",
  "track",
  "order",
  "privacy",
  "wishlist",
  "reset-password",
  "maintenance",
  "pages",
  "uploads",
  "search",
  "sitemap",
  "robots",
  "favicon",
];

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "At least 2 characters")
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single dashes, e.g. delivery-and-returns")
  .refine((v) => !RESERVED_SLUGS.includes(v), "That address is used by the shop. Pick another, e.g. about-us");

const noMarkup = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !/<\/?[a-z!][^>]*>/i.test(v), "Use plain text (no HTML tags)");

export const pageInput = z.object({
  slug,
  title: noMarkup(120).pipe(z.string().min(1, "Add a title")),
  /** Paragraphs separated by a blank line. */
  body: noMarkup(20_000).default(""),
  seoTitle: noMarkup(70).nullable().optional(),
  seoDescription: noMarkup(170).nullable().optional(),
  published: z.boolean().default(false),
  showInFooter: z.boolean().default(false),
  sort: z.number().int().min(0).max(10_000).optional(),
});
export type PageInput = z.infer<typeof pageInput>;

/** "Para one\n\nPara two" -> ["Para one", "Para two"] (single line breaks kept inside a paragraph). */
export function pageParagraphs(body: string) {
  return body
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export type PublicPage = {
  slug: string;
  title: string;
  body: string;
  paragraphs: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: string;
};

const toPublic = (p: typeof s.pages.$inferSelect): PublicPage => ({
  slug: p.slug,
  title: p.title,
  body: p.body,
  paragraphs: pageParagraphs(p.body),
  seoTitle: p.seoTitle,
  seoDescription: p.seoDescription,
  updatedAt: p.updatedAt.toISOString(),
});

export async function getPublishedPage(db: DB, slugValue: string): Promise<PublicPage | null> {
  const p = await db.query.pages.findFirst({ where: eq(s.pages.slug, slugValue.toLowerCase()) });
  return p && p.published ? toPublic(p) : null;
}

export async function listFooterPagesDb(db: DB) {
  const list = await db
    .select()
    .from(s.pages)
    .where(sql`${s.pages.published} and ${s.pages.showInFooter}`)
    .orderBy(asc(s.pages.sort), asc(s.pages.title));
  return list.map((p) => ({ slug: p.slug, title: p.title, href: pageHref(p.slug) }));
}

export async function listPublishedPages(db: DB) {
  return db.select({ slug: s.pages.slug, updatedAt: s.pages.updatedAt }).from(s.pages).where(eq(s.pages.published, true));
}

// ---------- admin ----------

export async function listPagesAdmin(db: DB) {
  const list = await db.select().from(s.pages).orderBy(asc(s.pages.sort), asc(s.pages.title));
  return list.map((p) => ({ ...p, href: pageHref(p.slug), words: p.body.split(/\s+/).filter(Boolean).length }));
}

export async function getPageAdmin(db: DB, id: string) {
  const p = await db.query.pages.findFirst({ where: eq(s.pages.id, id) });
  if (!p) throw notFound("Page not found");
  return { ...p, href: pageHref(p.slug) };
}

export async function savePage(db: DB, input: PageInput, id?: string) {
  const clash = await db.query.pages.findFirst({ where: eq(s.pages.slug, input.slug) });
  if (clash && clash.id !== id) throw conflict("slug_taken", "Another page already uses that address");
  const values = {
    slug: input.slug,
    title: input.title,
    body: input.body,
    seoTitle: input.seoTitle || null,
    seoDescription: input.seoDescription || null,
    published: input.published,
    showInFooter: input.showInFooter,
  };
  if (id) {
    const [row] = await db
      .update(s.pages)
      .set({ ...values, ...(input.sort !== undefined ? { sort: input.sort } : {}), updatedAt: new Date() })
      .where(eq(s.pages.id, id))
      .returning();
    if (!row) throw notFound("Page not found");
    return row;
  }
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.pages);
  const [row] = await db
    .insert(s.pages)
    .values({ ...values, sort: input.sort ?? n })
    .returning();
  return row;
}

export async function deletePage(db: DB, id: string) {
  const r = await db.delete(s.pages).where(eq(s.pages.id, id)).returning({ slug: s.pages.slug });
  if (!r.length) throw notFound("Page not found");
  return r[0];
}

export async function reorderPages(db: DB, ids: string[]) {
  for (const [i, id] of ids.entries()) await db.update(s.pages).set({ sort: i }).where(eq(s.pages.id, id));
}

/** Two starter pages: loaded by `npm run setup` (published) and shown without a database. */
export const demoPages: (PageInput & { sort: number })[] = [
  {
    slug: "about-us",
    title: "About us",
    body: "We make everyday clothing in honest fabrics, priced fairly and shipped fast.\n\nEvery piece is chosen to be worn often and kept for years. If something isn't right, tell us and we'll make it right.\n\nThis is sample text: edit it in Admin → Pages.",
    seoTitle: null,
    seoDescription: "Who we are and what we make.",
    published: true,
    showInFooter: true,
    sort: 0,
  },
  {
    slug: "delivery-and-returns",
    title: "Delivery & returns",
    body: "Standard delivery takes 2 to 4 working days and is free on orders over £35. Express delivery arrives the next working day.\n\nYou can return anything unworn within 30 days for a full refund. Start a return from your account or contact us.\n\nCash on delivery orders are paid to the courier when your parcel arrives.",
    seoTitle: null,
    seoDescription: "Delivery times, costs and how returns work.",
    published: true,
    showInFooter: true,
    sort: 1,
  },
];
