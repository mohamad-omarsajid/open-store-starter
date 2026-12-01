import { z } from "zod";
import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { getCartLines, setCart } from "@/server/cart/service";
import { lineSchema } from "@/server/checkout/schemas";
import { handle, json, readJson, requireDatabase } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

/** Signed-in customer's saved cart: variant ids + quantities (prices via /api/cart/quote). */
export const GET = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  return json({ lines: await getCartLines(getDb(), user.id) });
});

/** Replaces the saved cart with the browser's list. */
export const PUT = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "write", user.id);
  const body = await readJson(req, z.object({ lines: z.array(lineSchema).max(50) }));
  return json({ lines: await setCart(getDb(), user.id, body.lines) });
});
