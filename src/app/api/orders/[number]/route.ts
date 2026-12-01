import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { getMyOrder } from "@/server/orders/queries";
import { handle, json, requireDatabase } from "@/server/http";
import { notFound } from "@/server/errors";

/** One of the customer's own orders, with the status timeline. Used by the confirmation page too. */
export const GET = handle<{ params: Promise<{ number: string }> }>(async (req, { params }) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  const number = decodeURIComponent((await params).number).toUpperCase();
  if (!/^[A-Z0-9-]{4,40}$/.test(number)) throw notFound("Order not found");
  return json({ order: await getMyOrder(getDb(), user.id, number) });
});
