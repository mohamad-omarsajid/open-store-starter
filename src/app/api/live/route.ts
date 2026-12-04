import { and, eq } from "drizzle-orm";
import { getDb, hasDatabase } from "@/db";
import * as s from "@/db/schema";
import { getLiveVersion } from "@/server/live";
import { getSessionFrom } from "@/server/auth/session";

/**
 * GET /api/live[?order=NUMBER]: tiny "has anything changed?" answer for open shop pages.
 * v = when the admin last changed the shop. o = when the signed-in customer's own order last
 * changed (status, payment), only for its owner. Pages refresh in place when either moves.
 */
export async function GET(req: Request) {
  const headers = { "cache-control": "no-store" };
  if (!hasDatabase()) return Response.json({ v: 0 }, { headers });
  const db = getDb();
  const number = new URL(req.url).searchParams.get("order")?.toUpperCase().slice(0, 40);
  if (!number) return Response.json({ v: await getLiveVersion(db) }, { headers });
  const [v, session] = await Promise.all([getLiveVersion(db), getSessionFrom(req.headers)]);
  if (!session) return Response.json({ v }, { headers });
  const order = await db.query.orders.findFirst({
    columns: { updatedAt: true },
    where: and(eq(s.orders.number, number), eq(s.orders.userId, session.user.id)),
  });
  return Response.json({ v, o: order ? order.updatedAt.getTime() : null }, { headers });
}
