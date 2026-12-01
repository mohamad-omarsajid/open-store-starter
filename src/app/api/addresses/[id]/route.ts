import { z } from "zod";
import { getDb } from "@/db";
import { requireCustomer } from "@/server/auth/session";
import { addressSchema } from "@/server/checkout/schemas";
import { deleteAddress, saveAddress } from "@/server/customers/addresses";
import { handle, json, readJson, requireDatabase } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle<Ctx>(async (req, { params }) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "write", user.id);
  const { id } = await params;
  const input = await readJson(req, addressSchema.extend({ isDefault: z.boolean().optional() }));
  return json({ address: await saveAddress(getDb(), user.id, input, id) });
});

export const DELETE = handle<Ctx>(async (req, { params }) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  const { id } = await params;
  await deleteAddress(getDb(), user.id, id);
  return json({ ok: true });
});
