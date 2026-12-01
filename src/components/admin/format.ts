/**
 * Server- and client-safe formatting for the admin. Amounts are always shown
 * in the store's base currency (never the shopper's display currency).
 */
import { baseCurrency, currencies, store } from "@/config/store";

const TZ = store.timeZone;
const locale = currencies[baseCurrency].locale;

const moneyFmt = new Intl.NumberFormat(locale, { style: "currency", currency: baseCurrency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyShortFmt = new Intl.NumberFormat(locale, { style: "currency", currency: baseCurrency, maximumFractionDigits: 0 });

/** 14900 → "£149.00" */
export function money(minor: number) {
  return moneyFmt.format(minor / 100);
}

/** 14900 → "£149" (for chart labels and headlines) */
export function moneyShort(minor: number) {
  return moneyShortFmt.format(Math.round(minor / 100));
}

/** Pence → "149.00" for number inputs and CSV. */
export function toPounds(minor: number) {
  return (minor / 100).toFixed(2);
}

/** "149.5" → 14950; returns null when not a valid non-negative amount. */
export function fromPounds(input: string): number | null {
  const s = input.trim().replace(/^£/, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export function pct(n: number, digits = 1) {
  return `${(n * 100).toFixed(digits)}%`;
}

const dateTime = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dateOnly = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const dayShort = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric" });
const timeOnly = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const longDate = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

type D = string | number | Date;
const d = (v: D) => (v instanceof Date ? v : new Date(v));

export const fmt = {
  dateTime: (v: D) => dateTime.format(d(v)),
  date: (v: D) => dateOnly.format(d(v)),
  day: (v: D) => dayShort.format(d(v)),
  time: (v: D) => timeOnly.format(d(v)),
  long: (v: D) => longDate.format(d(v)),
};

/** "3 days ago" relative to a given now (the preview uses a fixed now). */
export function ago(v: D, now: D) {
  const diff = d(now).getTime() - d(v).getTime();
  const min = Math.round(diff / 60_000);
  if (min < 60) return `${Math.max(1, min)} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export const itemsLabel = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;
