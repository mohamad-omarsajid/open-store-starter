import { definePaymentPlugin } from "@/server/payments/types";

/**
 * Cash on delivery. The order stays Unpaid until the admin marks it Paid on delivery
 * (POST /api/admin/orders/:id/mark-paid). Limits: countries and maximum order value.
 */
export default definePaymentPlugin({
  id: "cod",
  name: "Cash on delivery",
  description: "Customer pays the courier in cash. You mark the order paid after delivery.",
  kind: "offline",
  currencies: "any",
  settingsSchema: [
    { key: "countries", label: "Allowed countries", type: "countries", help: "ISO codes, e.g. GB, PK. Empty = every country you ship to." },
    { key: "maxOrder", label: "Maximum order value (minor units of base currency)", type: "number", help: "0 = no limit" },
    { key: "instructions", label: "Instructions shown at checkout", type: "text" },
  ],

  isAvailable({ country, totalBase }, settings) {
    const countries = Array.isArray(settings.countries) ? (settings.countries as string[]).map((c) => c.toUpperCase()) : [];
    if (countries.length && !countries.includes(country.toUpperCase())) return "Cash on delivery is not available in your country";
    const max = Number(settings.maxOrder ?? 0);
    if (max > 0 && totalBase > max) return "Order is above the cash on delivery limit";
    return true;
  },

  async createPayment() {
    return { type: "none" };
  },
});
