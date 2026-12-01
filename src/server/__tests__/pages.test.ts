import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import { deletePage, getPublishedPage, listFooterPagesDb, listPagesAdmin, pageInput, pageParagraphs, reorderPages, savePage } from "../pages/service";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

describe("pages manager", () => {
  it("seeds the two starter pages, published and in the footer", async () => {
    const list = await listPagesAdmin(db);
    expect(list.map((p) => p.slug)).toEqual(["about-us", "delivery-and-returns"]);
    expect((await listFooterPagesDb(db)).map((p) => p.href)).toEqual(["/pages/about-us", "/pages/delivery-and-returns"]);
    const about = await getPublishedPage(db, "about-us");
    expect(about!.paragraphs.length).toBe(3);
  });

  it("validates slugs, refuses reserved ones and markup", () => {
    const base = { title: "FAQ", body: "Q\n\nA", published: true, showInFooter: false };
    expect(pageInput.safeParse({ ...base, slug: "faq" }).success).toBe(true);
    expect(pageInput.safeParse({ ...base, slug: "Shipping Info" }).success).toBe(false);
    expect(pageInput.safeParse({ ...base, slug: "shop" }).success).toBe(false);
    expect(pageInput.safeParse({ ...base, slug: "admin" }).success).toBe(false);
    expect(pageInput.safeParse({ ...base, slug: "pages" }).success).toBe(false);
    expect(pageInput.safeParse({ ...base, slug: "faq", body: "Hi <script>alert(1)</script>" }).success).toBe(false);
    expect(pageInput.safeParse({ ...base, slug: "faq", title: "<b>FAQ</b>" }).success).toBe(false);
    expect(pageInput.safeParse({ ...base, slug: "faq", body: "Prices < £20 and > £5 are fine" }).success).toBe(true);
  });

  it("creates, publishes, reorders, footers and deletes", async () => {
    const draft = await savePage(db, pageInput.parse({ slug: "faq", title: "FAQ", body: "One\n\n\nTwo\nstill two", published: false, showInFooter: true }));
    expect(await getPublishedPage(db, "faq")).toBeNull(); // drafts aren't public
    await expect(savePage(db, pageInput.parse({ slug: "about-us", title: "Dup", body: "", published: true, showInFooter: false }))).rejects.toMatchObject({
      code: "slug_taken",
    });
    await savePage(db, pageInput.parse({ slug: "faq", title: "FAQ", body: draft.body, published: true, showInFooter: true }), draft.id);
    expect((await getPublishedPage(db, "faq"))!.paragraphs).toEqual(["One", "Two\nstill two"]);
    const ids = (await listPagesAdmin(db)).map((p) => p.id);
    await reorderPages(db, [...ids].reverse());
    expect((await listFooterPagesDb(db)).map((p) => p.slug)).toEqual(["faq", "delivery-and-returns", "about-us"]);
    await deletePage(db, draft.id);
    expect(await getPublishedPage(db, "faq")).toBeNull();
    expect(pageParagraphs("a\r\n\r\nb")).toEqual(["a", "b"]);
  });
});

describe("database status", () => {
  it("reports PGlite as the temporary dev database, never shows credentials, round-trips", async () => {
    const { databaseStatus, databaseRoundTrip, describeUrl, notConfiguredStatus } = await import("../admin/database");
    const st = await databaseStatus(db, "postgresql://shop_user:s3cret-pass@127.0.0.1:5433/postgres?sslmode=disable");
    expect(st).toMatchObject({
      configured: true,
      connected: true,
      kind: "temporary (PGlite dev)",
      developmentOnly: true,
      host: "127.0.0.1:5433",
      database: "postgres",
      migrationsUpToDate: true,
    });
    expect(st.productCount).toBeGreaterThan(0);
    expect(JSON.stringify(st)).not.toMatch(/s3cret|shop_user/);
    expect(describeUrl("postgresql://u:p@ep-x.eu.aws.neon.tech/shop?sslmode=require")).toEqual({ host: "ep-x.eu.aws.neon.tech", database: "shop" });
    expect(notConfiguredStatus()).toMatchObject({ configured: false, kind: "not configured" });
    expect(await databaseRoundTrip(db)).toMatchObject({ ok: true });
  });
});
