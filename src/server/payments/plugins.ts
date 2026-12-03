import type { PaymentPlugin } from "./types";
import stripe from "../../../plugins/payments/stripe";
import paypal from "../../../plugins/payments/paypal";
import jazzcash from "../../../plugins/payments/jazzcash";
import cod from "../../../plugins/payments/cod";
import { isManualId, manualPlugin } from "./manual";

/**
 * Installed payment plugins. To add a gateway, put it in plugins/payments/<id>/
 * and add it to this list. Turning it on and entering keys happens in /admin.
 * Owner-defined offline methods ("manual:<slug>", see ./manual.ts) are not listed
 * here: they live in the database and getPlugin() builds their plugin on demand.
 */
export const paymentPlugins: PaymentPlugin[] = [stripe, paypal, jazzcash, cod];

/** A built-in (code) plugin only: what /admin > Payments configures with keys. */
export function getBuiltinPlugin(id: string): PaymentPlugin | undefined {
  return paymentPlugins.find((p) => p.id === id);
}

export function getPlugin(id: string): PaymentPlugin | undefined {
  return getBuiltinPlugin(id) ?? (isManualId(id) ? manualPlugin(id) : undefined);
}

/** Orders the admin marks paid by hand (cash on delivery and manual methods). */
export function isOfflineProvider(id: string): boolean {
  return getPlugin(id)?.kind === "offline";
}
