import { randomBytes } from "node:crypto";
import { asc, eq, like } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { AppError, notFound } from "../errors";
import { definePaymentPlugin, type PaymentPlugin, type PaymentSettings } from "./types";

/**
 * Owner-defined offline payment methods ("Bank transfer", "EasyPaisa: send to 03xx...").
 * Stored as payment_providers rows with id "manual:<slug>": `enabled` plus
 * publicSettings { name, instructions, countries }. Orders paid this way stay Unpaid
 * until the admin marks them paid, exactly like cash on delivery.
 */

export const MANUAL_PREFIX = "manual:";
/** Ids stay within the checkout schema's 40-character paymentMethod limit ("manual:" + at most 32). */
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

export function isManualId(id: string) {
  return id.startsWith(MANUAL_PREFIX) && SLUG.test(id.slice(MANUAL_PREFIX.length));
}

/** One line of text only: no control characters (instructions keep their line breaks). */
const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), "Use plain text on one line");

export const manualMethodInput = z
  .object({
    name: line(60).pipe(z.string().min(1, "Give the method a name")),
    instructions: z
      .string()
      .trim()
      .max(1000)
      .refine((v) => !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(v), "Use plain text")
      .pipe(z.string().min(1, "Tell customers how to pay")),
    countries: z
      .array(z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Two-letter country codes"))
      .max(250)
      .default([])
      .transform((c) => [...new Set(c)]),
    enabled: z.boolean().default(true),
  })
  .strict();

export type ManualMethodInput = z.input<typeof manualMethodInput>;
export type ManualMethod = { id: string; name: string; instructions: string; countries: string[]; enabled: boolean };

/** The plugin behind every manual method: offline, any currency, optional country limit. */
export function manualPlugin(id: string): PaymentPlugin {
  return definePaymentPlugin({
    id,
    name: "Manual payment",
    description: "Customer pays you directly; you mark the order paid.",
    kind: "offline",
    currencies: "any",
    settingsSchema: [
      { key: "name", label: "Name shown at checkout", type: "text", required: true },
      { key: "instructions", label: "Instructions", type: "text", required: true },
      { key: "countries", label: "Allowed countries", type: "countries" },
    ],
    isAvailable({ country }, settings) {
      const countries = Array.isArray(settings.countries) ? (settings.countries as string[]).map((c) => c.toUpperCase()) : [];
      if (countries.length && !countries.includes(country.toUpperCase())) return "Not available in your country";
      return true;
    },
    async createPayment() {
      return { type: "none" };
    },
  });
}

function toMethod(row: typeof s.paymentProviders.$inferSelect): ManualMethod {
  const p = row.publicSettings ?? {};
  return {
    id: row.id,
    name: typeof p.name === "string" ? p.name : "Manual payment",
    instructions: typeof p.instructions === "string" ? p.instructions : "",
    countries: Array.isArray(p.countries) ? p.countries.filter((c): c is string => typeof c === "string") : [],
    enabled: row.enabled,
  };
}

export async function listManualMethods(db: DB): Promise<ManualMethod[]> {
  const rows = await db
    .select()
    .from(s.paymentProviders)
    .where(like(s.paymentProviders.id, `${MANUAL_PREFIX}%`))
    .orderBy(asc(s.paymentProviders.sort), asc(s.paymentProviders.id));
  return rows.filter((r) => isManualId(r.id)).map(toMethod);
}

export async function getManualMethod(db: DB, id: string): Promise<ManualMethod | null> {
  if (!isManualId(id)) return null;
  const row = await db.query.paymentProviders.findFirst({ where: eq(s.paymentProviders.id, id) });
  return row ? toMethod(row) : null;
}

/** Settings in the shape the plugin's isAvailable expects. */
export function manualSettings(m: ManualMethod): PaymentSettings {
  return { name: m.name, instructions: m.instructions, countries: m.countries };
}

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 25)
    .replace(/-+$/g, "");
  return `${base || "method"}-${randomBytes(3).toString("hex")}`;
}

const MAX_METHODS = 20;

export async function createManualMethod(db: DB, raw: unknown): Promise<ManualMethod> {
  const input = manualMethodInput.parse(raw);
  const existing = await listManualMethods(db);
  if (existing.length >= MAX_METHODS) throw new AppError("too_many", `Up to ${MAX_METHODS} manual payment methods`, 400);
  const id = `${MANUAL_PREFIX}${slugify(input.name)}`;
  const [row] = await db
    .insert(s.paymentProviders)
    .values({
      id,
      enabled: input.enabled,
      publicSettings: { name: input.name, instructions: input.instructions, countries: input.countries },
      secretSettingsEnc: null,
      sort: existing.length,
    })
    .returning();
  return toMethod(row);
}

export async function updateManualMethod(db: DB, id: string, raw: unknown): Promise<ManualMethod> {
  if (!isManualId(id)) throw notFound("Unknown payment method");
  const input = manualMethodInput.parse(raw);
  const [row] = await db
    .update(s.paymentProviders)
    .set({
      enabled: input.enabled,
      publicSettings: { name: input.name, instructions: input.instructions, countries: input.countries },
      updatedAt: new Date(),
    })
    .where(eq(s.paymentProviders.id, id))
    .returning();
  if (!row) throw notFound("Unknown payment method");
  return toMethod(row);
}

/** Removes the method from checkout. Past orders keep its id and can still be marked paid. */
export async function deleteManualMethod(db: DB, id: string) {
  if (!isManualId(id)) throw notFound("Unknown payment method");
  const deleted = await db.delete(s.paymentProviders).where(eq(s.paymentProviders.id, id)).returning({ id: s.paymentProviders.id });
  if (!deleted.length) throw notFound("Unknown payment method");
  return { ok: true };
}

/** Readable label for an order's payment method id when the method may have been deleted. */
export function manualLabelFromId(id: string) {
  const slug = id.slice(MANUAL_PREFIX.length).replace(/-[0-9a-f]{6}$/, "");
  const words = slug.replace(/-/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Manual payment";
}
