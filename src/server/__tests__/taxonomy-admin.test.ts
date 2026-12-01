import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import * as cat from "../admin/catalog-admin";
import { getTaxonomy } from "../catalog/queries";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

describe("category and department editors (tile photos live here)", () => {
  it("validates photos, saves, reorders and renames", async () => {
    expect(cat.categoryInput.safeParse({ id: "shirts", label: "Shirts", photo: "javascript:alert(1)" }).success).toBe(false);
    expect(cat.categoryInput.safeParse({ id: "shirts", label: "Shirts", photo: "/uploads/" + "a".repeat(32) + ".jpg" }).success).toBe(true);
    expect(cat.attributeValueInput.safeParse({ slug: "men", label: "Men", photo: "data:image/png;base64,x" }).success).toBe(false);

    await cat.upsertCategory(
      db,
      cat.categoryInput.parse({ id: "shirts", label: "Shirts & Polos", blurb: "Button-ups", photo: "https://images.example/shirts.jpg" }),
    );
    await cat.upsertAttributeValue(db, "audience", cat.attributeValueInput.parse({ slug: "men", label: "Men", photo: "https://images.example/men.jpg" }));
    await cat.updateAttribute(db, "audience", { label: "Department" });

    const before = (await getTaxonomy(db)).categories.map((c) => c.id);
    await cat.reorderCategories(db, [...before].reverse());
    await cat.reorderAttributeValues(db, "audience", ["juniors", "women", "men"]);

    const t = await getTaxonomy(db);
    expect(t.categories.map((c) => c.id)).toEqual([...before].reverse());
    expect(t.categories.find((c) => c.id === "shirts")).toMatchObject({ label: "Shirts & Polos", photo: "https://images.example/shirts.jpg" });
    const dept = t.attributes.find((a) => a.key === "audience")!;
    expect(dept.label).toBe("Department");
    expect(dept.values.map((v) => v.id)).toEqual(["juniors", "women", "men"]);
    expect(dept.values.find((v) => v.id === "men")!.photo).toBe("https://images.example/men.jpg");

    await expect(cat.deleteCategory(db, "shirts")).rejects.toMatchObject({ code: "in_use" });
  });
});

describe("attribute value usage", () => {
  it("reports productCount and refuses deleting a value in use", async () => {
    const dept = (await cat.listAttributes(db)).find((a) => a.key === "audience")!;
    const men = dept.values.find((v) => v.slug === "men")!;
    expect(men.productCount).toBeGreaterThan(0);
    await expect(cat.deleteAttributeValue(db, "audience", "men")).rejects.toMatchObject({ code: "in_use", status: 409 });
    await cat.upsertAttributeValue(db, "audience", cat.attributeValueInput.parse({ slug: "unused", label: "Unused" }));
    expect((await cat.listAttributes(db)).find((a) => a.key === "audience")!.values.find((v) => v.slug === "unused")!.productCount).toBe(0);
    await cat.deleteAttributeValue(db, "audience", "unused");
  });
});
