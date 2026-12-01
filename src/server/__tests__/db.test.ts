import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import { rows } from "@/db/types";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

describe("migrations + seed", () => {
  it("loads the demo catalogue with search fields", async () => {
    const r = rows<{ n: number; v: number }>(await db.execute(sql`select count(*)::int n, count(search_vector)::int v from products`));
    expect(r[0].n).toBeGreaterThan(10);
    expect(r[0].v).toBe(r[0].n);
    const terms = rows<{ n: number }>(await db.execute(sql`select count(*)::int n from search_terms`));
    expect(terms[0].n).toBeGreaterThan(20);
  });
});
