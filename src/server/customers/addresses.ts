import { and, desc, eq, ne } from "drizzle-orm";
import type { z } from "zod";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { notFound } from "../errors";
import type { addressSchema } from "../checkout/schemas";

type AddressInput = z.infer<typeof addressSchema>;

export async function listAddresses(db: DB, userId: string) {
  return db.select().from(s.addresses).where(eq(s.addresses.userId, userId)).orderBy(desc(s.addresses.isDefault), desc(s.addresses.updatedAt));
}

export async function getAddress(db: DB, userId: string, id: string) {
  const a = await db.query.addresses.findFirst({ where: and(eq(s.addresses.id, id), eq(s.addresses.userId, userId)) });
  if (!a) throw notFound("Address not found");
  return a;
}

export async function saveAddress(db: DB, userId: string, input: AddressInput & { isDefault?: boolean }, id?: string) {
  return db.transaction(async (tx) => {
    const count = (await tx.select({ id: s.addresses.id }).from(s.addresses).where(eq(s.addresses.userId, userId))).length;
    const isDefault = input.isDefault ?? count === 0;
    const values = {
      name: input.name,
      line1: input.line1,
      line2: input.line2 ?? null,
      city: input.city,
      region: input.region ?? null,
      postcode: input.postcode ?? "",
      country: input.country,
      phone: input.phone ?? null,
      isDefault,
    };
    let row;
    if (id) {
      [row] = await tx
        .update(s.addresses)
        .set(values)
        .where(and(eq(s.addresses.id, id), eq(s.addresses.userId, userId)))
        .returning();
      if (!row) throw notFound("Address not found");
    } else {
      if (count >= 20) throw notFound("Address book is full (20)");
      [row] = await tx
        .insert(s.addresses)
        .values({ userId, ...values })
        .returning();
    }
    if (isDefault) {
      await tx
        .update(s.addresses)
        .set({ isDefault: false })
        .where(and(eq(s.addresses.userId, userId), ne(s.addresses.id, row.id)));
    }
    return row;
  });
}

export async function deleteAddress(db: DB, userId: string, id: string) {
  const deleted = await db
    .delete(s.addresses)
    .where(and(eq(s.addresses.id, id), eq(s.addresses.userId, userId)))
    .returning({ id: s.addresses.id });
  if (!deleted.length) throw notFound("Address not found");
}

export function toAddressJson(a: typeof s.addresses.$inferSelect): s.AddressJson {
  return { name: a.name, line1: a.line1, line2: a.line2, city: a.city, region: a.region, postcode: a.postcode, country: a.country, phone: a.phone };
}
