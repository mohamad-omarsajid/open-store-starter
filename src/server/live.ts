import "server-only";
import { eq, sql } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";

const ID = "store";
/** Every open shop tab asks every few seconds; one database read per second answers them all. */
const FRESH_MS = 1000;
const g = globalThis as unknown as { __storeLive?: { v: number; at: number; pending?: Promise<number> } };

/** Records that the shop changed (called after every successful admin write). */
export async function bumpLiveVersion(db: DB) {
  const [row] = await db
    .insert(s.liveVersion)
    .values({ id: ID, changedAt: new Date() })
    .onConflictDoUpdate({ target: s.liveVersion.id, set: { changedAt: sql`now()` } })
    .returning({ changedAt: s.liveVersion.changedAt });
  // This server knows at once; others pick it up within a second.
  if (row) g.__storeLive = { v: row.changedAt.getTime(), at: Date.now() };
}

/** Milliseconds of the last change, or 0 before the first one. */
export async function getLiveVersion(db: DB) {
  const c = g.__storeLive;
  if (c && Date.now() - c.at < FRESH_MS) return c.v;
  if (c?.pending) return c.pending;
  const pending = db.query.liveVersion
    .findFirst({ where: eq(s.liveVersion.id, ID) })
    .then((row) => {
      const v = row ? row.changedAt.getTime() : 0;
      g.__storeLive = { v, at: Date.now() };
      return v;
    })
    .catch((err) => {
      if (g.__storeLive) g.__storeLive.pending = undefined;
      throw err;
    });
  g.__storeLive = { v: c?.v ?? 0, at: c?.at ?? 0, pending };
  return pending;
}
