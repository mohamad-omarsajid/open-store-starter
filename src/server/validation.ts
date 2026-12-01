import { z } from "zod";

/**
 * PATCH schema from an object schema: validates the fields that were sent and
 * returns ONLY those. (Zod 4's `.partial()` still fills in `.default()` values,
 * which would overwrite fields the client didn't send.)
 */
export function patchOf<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const partial = schema.partial();
  type Out = Partial<z.output<typeof partial>>;
  return z.looseObject({}).transform((raw, ctx): Out => {
    const r = partial.safeParse(raw);
    if (!r.success) {
      for (const i of r.error.issues) ctx.addIssue({ code: "custom", message: i.message, path: i.path });
      return z.NEVER;
    }
    const sent = new Set(Object.keys(raw));
    return Object.fromEntries(Object.entries(r.data as object).filter(([k]) => sent.has(k))) as Out;
  });
}
