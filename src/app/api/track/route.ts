import { z } from "zod";
import { getDb } from "@/db";
import { trackOrder } from "@/server/orders/queries";
import { handle, json, readJson, requireDatabase } from "@/server/http";
import { enforce, enforceKey } from "@/server/security/rate-limit";

/** Public order tracking with order number + email (no login). Rate limited against guessing. */
export const POST = handle(async (req) => {
  requireDatabase();
  await enforce(req, "track");
  const body = await readJson(req, z.object({ number: z.string().trim().min(4).max(40), email: z.string().trim().email().max(200) }));
  await enforceKey("track", body.number.toUpperCase());
  return json({ order: await trackOrder(getDb(), body.number, body.email) });
});
