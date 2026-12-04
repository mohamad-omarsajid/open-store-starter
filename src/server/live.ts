import "server-only";
import { eq, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";

const ID = "store";

/** Records that the shop changed (called after every successful admin write). */
export async function bumpLiveVersion(db: DB) {
  await db
    .insert(s.liveVersion)
    .values({ id: ID, changedAt: new Date() })
    .onConflictDoUpdate({ target: s.liveVersion.id, set: { changedAt: sql`now()` } });
}

/** Milliseconds of the last change, or 0 before the first one. */
export async function getLiveVersion(db: DB) {
  const row = await db.query.liveVersion.findFirst({ where: eq(s.liveVersion.id, ID) });
  return row ? row.changedAt.getTime() : 0;
}
