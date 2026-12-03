import { eq } from "drizzle-orm";
import type { DB } from "@/db/types";
import * as s from "@/db/schema";
import { decrypt, encrypt, mask } from "../security/crypto";
import { getBuiltinPlugin, paymentPlugins } from "./plugins";
import { listManualMethods, manualPlugin, manualSettings } from "./manual";
import type { AvailabilityInput, PaymentContext, PaymentPlugin, PaymentSettings } from "./types";
import { getSetting } from "../settings";

/**
 * Resolves a plugin's settings: values saved in /admin (secrets decrypted on the
 * server only), falling back to the environment variable named in the plugin's schema.
 */
export async function resolveSettings(db: DB, plugin: PaymentPlugin): Promise<{ enabled: boolean; settings: PaymentSettings }> {
  const row = await db.query.paymentProviders.findFirst({ where: eq(s.paymentProviders.id, plugin.id) });
  const secrets = readSecrets(row?.secretSettingsEnc ?? null);
  const settings: PaymentSettings = {};
  for (const field of plugin.settingsSchema) {
    const saved = field.type === "secret" ? secrets[field.key] : row?.publicSettings?.[field.key];
    const fromEnv = field.env ? process.env[field.env] : undefined;
    settings[field.key] = saved !== undefined && saved !== "" ? saved : fromEnv;
  }
  return { enabled: Boolean(row?.enabled), settings };
}

function readSecrets(blob: string | null): Record<string, unknown> {
  if (!blob) return {};
  try {
    return JSON.parse(decrypt(blob));
  } catch {
    return {};
  }
}

export function missingRequired(plugin: PaymentPlugin, settings: PaymentSettings) {
  return plugin.settingsSchema.filter((f) => f.required && (settings[f.key] === undefined || settings[f.key] === "")).map((f) => f.key);
}

export function appUrl() {
  return (process.env.APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function paymentContext(db: DB, plugin: PaymentPlugin): Promise<PaymentContext> {
  const [{ settings }, storeCfg] = await Promise.all([resolveSettings(db, plugin), getSetting(db, "store")]);
  return { settings, appUrl: appUrl(), storeName: storeCfg.name };
}

export function supportsCurrency(plugin: PaymentPlugin, currency: string) {
  return plugin.currencies === "any" || plugin.currencies.includes(currency.toUpperCase());
}

/** What the gateway charges: the display currency if supported, else the base, else the first enabled one it supports. */
export function chargeCurrencyFor(plugin: PaymentPlugin, display: string, base: string, enabled: string[]) {
  if (supportsCurrency(plugin, display) && enabled.includes(display)) return display;
  if (supportsCurrency(plugin, base)) return base;
  return enabled.find((c) => supportsCurrency(plugin, c)) ?? null;
}

export type PaymentOption = {
  id: string;
  name: string;
  description: string;
  kind: "online" | "offline";
  available: boolean;
  reason?: string;
  chargeCurrency: string | null;
  instructions?: string;
};

/** Payment methods for a checkout, with the reason when one is unavailable (e.g. the COD limit). */
export async function paymentOptions(db: DB, input: AvailabilityInput, enabledCurrencies: string[]): Promise<PaymentOption[]> {
  const out: PaymentOption[] = [];
  for (const plugin of paymentPlugins) {
    const { enabled, settings } = await resolveSettings(db, plugin);
    if (!enabled) continue;
    // Switched on but not configured: hide it rather than fail at payment time.
    if (missingRequired(plugin, settings).length) continue;
    const chargeCurrency = chargeCurrencyFor(plugin, input.currency, input.baseCurrency, enabledCurrencies);
    let reason: string | undefined;
    if (!chargeCurrency) reason = "Not available in this currency";
    else if (plugin.isAvailable) {
      const ok = plugin.isAvailable(input, settings);
      if (ok !== true) reason = ok;
    }
    out.push({
      id: plugin.id,
      name: plugin.name,
      description: plugin.description,
      kind: plugin.kind,
      available: !reason,
      reason,
      chargeCurrency,
      instructions: typeof settings.instructions === "string" ? settings.instructions : undefined,
    });
  }
  // Owner-defined offline methods (bank transfer, wallet transfer...): name + instructions from /admin.
  for (const m of await listManualMethods(db)) {
    if (!m.enabled) continue;
    const ok = manualPlugin(m.id).isAvailable!(input, manualSettings(m));
    const reason = ok === true ? undefined : ok;
    out.push({
      id: m.id,
      name: m.name,
      description: m.instructions,
      kind: "offline",
      available: !reason,
      reason,
      // Like cash on delivery: no gateway, the order is recorded in the display (or base) currency.
      chargeCurrency: enabledCurrencies.includes(input.currency) ? input.currency : input.baseCurrency,
      instructions: m.instructions,
    });
  }
  return out;
}

/** Admin view of every plugin. Secrets are never returned, only a masked hint ("••••wxyz"). */
export async function providerAdminView(db: DB) {
  const out = [];
  for (const plugin of paymentPlugins) {
    const row = await db.query.paymentProviders.findFirst({ where: eq(s.paymentProviders.id, plugin.id) });
    const secrets = readSecrets(row?.secretSettingsEnc ?? null);
    const { settings } = await resolveSettings(db, plugin);
    const missing = missingRequired(plugin, settings);
    out.push({
      id: plugin.id,
      name: plugin.name,
      description: plugin.description,
      kind: plugin.kind,
      setupHelp: plugin.setupHelp ?? null,
      /** Switched on and every required key present: customers can pay with it. */
      connected: Boolean(row?.enabled) && missing.length === 0,
      enabled: Boolean(row?.enabled),
      fields: plugin.settingsSchema.map((f) => {
        const v = settings[f.key];
        const savedInAdmin = f.type === "secret" ? secrets[f.key] !== undefined : row?.publicSettings?.[f.key] !== undefined;
        return {
          key: f.key,
          label: f.label,
          type: f.type,
          required: Boolean(f.required),
          options: f.options,
          help: f.help,
          env: f.env,
          value: f.type === "secret" ? undefined : (v ?? null),
          hint: f.type === "secret" && typeof v === "string" && v ? mask(v) : null,
          set: v !== undefined && v !== "",
          source: savedInAdmin ? "admin" : v !== undefined ? "env" : null,
        };
      }),
      missing,
    });
  }
  return out;
}

/** Saves the admin form. An empty secret field keeps the stored value; null clears it. */
export async function saveProviderSettings(db: DB, id: string, input: { enabled?: boolean; values?: Record<string, unknown> }) {
  const plugin = getBuiltinPlugin(id);
  if (!plugin) throw new Error("Unknown payment provider");
  const row = await db.query.paymentProviders.findFirst({ where: eq(s.paymentProviders.id, id) });
  const publicSettings: Record<string, unknown> = { ...(row?.publicSettings ?? {}) };
  const secrets = readSecrets(row?.secretSettingsEnc ?? null);
  for (const f of plugin.settingsSchema) {
    if (!input.values || !(f.key in input.values)) continue;
    const v = input.values[f.key];
    if (f.type === "secret") {
      if (typeof v === "string" && v.trim()) secrets[f.key] = v.trim();
      else if (v === null) delete secrets[f.key];
    } else if (v === null || v === "") {
      delete publicSettings[f.key];
    } else if (f.type === "number") {
      const n = Number(v);
      if (Number.isFinite(n)) publicSettings[f.key] = n;
    } else if (f.type === "boolean") publicSettings[f.key] = Boolean(v);
    else if (f.type === "countries") {
      publicSettings[f.key] = (Array.isArray(v) ? v : String(v).split(",")).map((c) => String(c).trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c));
    } else if (f.type === "select") {
      if (f.options?.includes(String(v))) publicSettings[f.key] = String(v);
    } else publicSettings[f.key] = String(v).slice(0, 2000);
  }
  const values = {
    enabled: input.enabled ?? row?.enabled ?? false,
    publicSettings,
    secretSettingsEnc: Object.keys(secrets).length ? encrypt(JSON.stringify(secrets)) : null,
  };
  await db
    .insert(s.paymentProviders)
    .values({ id, ...values })
    .onConflictDoUpdate({ target: s.paymentProviders.id, set: { ...values, updatedAt: new Date() } });
  const { settings } = await resolveSettings(db, plugin);
  return { missing: missingRequired(plugin, settings) };
}
