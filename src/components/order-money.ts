import { store } from "@/config/store";

/** Server-safe money for stored orders: always in the order's own currency. */
export function orderMoney(minor: number, currency: string) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: currency === "PKR" ? 0 : 2 }).format(minor / 100);
}

export const orderDate = (d: Date | string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: store.timeZone }).format(new Date(d));
