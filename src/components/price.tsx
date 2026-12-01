"use client";

import { currencies, type CurrencyCode } from "@/config/store";
import { useStore } from "./store-provider";

export function formatMoney(minor: number, code: CurrencyCode) {
  const c = currencies[code];
  const value = (minor / 100) * c.rate;
  return new Intl.NumberFormat(c.locale, {
    style: "currency",
    currency: code,
    maximumFractionDigits: code === "PKR" ? 0 : 2,
    minimumFractionDigits: code === "PKR" ? 0 : 2,
  }).format(value);
}

export function useMoney() {
  const { currency } = useStore();
  return (minor: number) => formatMoney(minor, currency);
}

export function Price({
  value,
  compareAt,
  prefix,
  className = "",
}: {
  value: number;
  compareAt?: number;
  prefix?: string;
  className?: string;
}) {
  const money = useMoney();
  const sale = compareAt && compareAt > value;
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 ${className}`}>
      <span className={sale ? "text-alert-ink" : undefined}>
        {prefix ? <span className="font-normal text-ink/60">{prefix} </span> : null}
        {money(value)}
      </span>
      {sale ? (
        <s className="text-[0.85em] font-normal text-ink/50">
          <span className="sr-only">was </span>
          {money(compareAt)}
        </s>
      ) : null}
    </span>
  );
}

/** Plain formatted amount in the shopper's display currency. */
export function Money({ value }: { value: number }) {
  const money = useMoney();
  return <>{money(value)}</>;
}
