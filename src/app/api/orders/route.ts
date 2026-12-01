import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { listMyOrders } from "@/server/orders/queries";
import { handle, json, requireDatabase } from "@/server/http";

/** The signed-in customer's orders, newest first. */
export const GET = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  return json({ orders: await listMyOrders(getDb(), user.id) });
});
