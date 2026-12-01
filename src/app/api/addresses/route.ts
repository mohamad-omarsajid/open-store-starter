import { z } from "zod";
import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { addressSchema } from "@/server/checkout/schemas";
import { listAddresses, saveAddress } from "@/server/customers/addresses";
import { handle, json, readJson, requireDatabase } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

const addressInput = addressSchema.extend({ isDefault: z.boolean().optional() });

/** The customer's saved addresses (default first). */
export const GET = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  return json({ addresses: await listAddresses(getDb(), user.id) });
});

export const POST = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "write", user.id);
  const input = await readJson(req, addressInput);
  return json({ address: await saveAddress(getDb(), user.id, input) }, { status: 201 });
});
