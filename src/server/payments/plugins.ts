import type { PaymentPlugin } from "./types";
import stripe from "../../../plugins/payments/stripe";
import paypal from "../../../plugins/payments/paypal";
import cod from "../../../plugins/payments/cod";

/**
 * Installed payment plugins. To add a gateway, put it in plugins/payments/<id>/
 * and add it to this list. Turning it on and entering keys happens in /admin.
 */
export const paymentPlugins: PaymentPlugin[] = [stripe, paypal, cod];

export function getPlugin(id: string): PaymentPlugin | undefined {
  return paymentPlugins.find((p) => p.id === id);
}
