import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./test-db";
import type { DB } from "@/db/types";
import { audit } from "../audit";
import { listAudit } from "../admin/audit-log";

let db: DB;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(async () => close?.());

describe("audit log viewer data", () => {
  it("filters by action prefix, entity and search, with totals", async () => {
    const who = { actorUserId: "a1", actorEmail: "owner@example.com", ip: "1.2.3.4" };
    await audit(db, { ...who, action: "order.refund", entity: "order", entityId: "o1", data: { amount: 100 } });
    await audit(db, { ...who, action: "order.status", entity: "order", entityId: "o1" });
    await audit(db, { ...who, action: "site.update", entity: "settings", entityId: "site" });
    const all = await listAudit(db, { page: 1, pageSize: 10 });
    expect(all.total).toBe(3);
    expect(all.items[0].action).toBe("site.update"); // newest first
    expect((await listAudit(db, { action: "order.", page: 1, pageSize: 10 })).total).toBe(2);
    expect((await listAudit(db, { entity: "order", entityId: "o1", action: "order.refund", page: 1, pageSize: 10 })).items[0].data).toEqual({ amount: 100 });
    expect((await listAudit(db, { search: "owner@", page: 1, pageSize: 1 })).items).toHaveLength(1);
    expect((await listAudit(db, { action: "%", page: 1, pageSize: 10 })).total).toBe(3); // wildcards are stripped
    expect(all.actions.map((a) => a.action)).toEqual(["order.refund", "order.status", "site.update"]);
  });
});
