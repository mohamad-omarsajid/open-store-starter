import type { DB } from "@/db/types";
import * as s from "@/db/schema";

/** Admin audit log (who did what, when). Stored in the database; the UI comes later. */
export async function audit(
  db: DB,
  e: { actorUserId: string | null; actorEmail?: string | null; action: string; entity?: string; entityId?: string | null; data?: unknown; ip?: string | null },
) {
  await db.insert(s.auditLog).values({
    actorUserId: e.actorUserId,
    actorEmail: e.actorEmail ?? null,
    action: e.action,
    entity: e.entity ?? null,
    entityId: e.entityId ?? null,
    data: e.data === undefined ? null : (JSON.parse(JSON.stringify(e.data)) as unknown),
    ip: e.ip ?? null,
  });
}
