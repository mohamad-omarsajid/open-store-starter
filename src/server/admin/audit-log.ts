import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";

export type AuditQuery = {
  /** action or action prefix, e.g. "order." or "order.refund" */
  action?: string;
  entity?: string;
  entityId?: string;
  /** matches actor email or action text */
  search?: string;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
};

/** Admin audit log for the viewer: newest first, with filters and a total. */
export async function listAudit(db: DB, q: AuditQuery) {
  const cond = and(
    q.action ? ilike(s.auditLog.action, `${q.action.replace(/[%_]/g, "")}%`) : undefined,
    q.entity ? eq(s.auditLog.entity, q.entity) : undefined,
    q.entityId ? eq(s.auditLog.entityId, q.entityId) : undefined,
    q.search ? or(ilike(s.auditLog.actorEmail, `%${q.search}%`), ilike(s.auditLog.action, `%${q.search}%`)) : undefined,
    q.from ? gte(s.auditLog.createdAt, q.from) : undefined,
    q.to ? lte(s.auditLog.createdAt, q.to) : undefined,
  );
  const [items, [{ total }], actions] = await Promise.all([
    db
      .select({
        id: s.auditLog.id,
        at: s.auditLog.createdAt,
        actorEmail: s.auditLog.actorEmail,
        action: s.auditLog.action,
        entity: s.auditLog.entity,
        entityId: s.auditLog.entityId,
        data: s.auditLog.data,
        ip: s.auditLog.ip,
      })
      .from(s.auditLog)
      .where(cond)
      .orderBy(desc(s.auditLog.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(s.auditLog)
      .where(cond),
    // For the filter dropdown: every action seen, with counts.
    db
      .select({ action: s.auditLog.action, count: sql<number>`count(*)::int` })
      .from(s.auditLog)
      .groupBy(s.auditLog.action)
      .orderBy(s.auditLog.action),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize, actions };
}
