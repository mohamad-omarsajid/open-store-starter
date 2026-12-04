"use client";

import { useState } from "react";
import { ConfirmButton } from "./confirm";
import { Field, SubmitFeedback, Toggle, useAdminSubmit, useUnsavedGuard } from "./form-kit";
import { submitCoupon, submitCouponDelete, type CouponInput } from "./submit";
import { btn, input } from "./ui";
import { fmt, fromPounds, money, toPounds } from "./format";

export type Coupon = CouponInput & { id: string; createdAt: string; redemptions: number; discountGiven: number; revenue: number; customers: number };
type Opt = { id: string; label: string };

function stateOf(c: Coupon, now: number) {
  if (!c.active) return { label: "Off", cls: "bg-line/70 text-ink/70" };
  if (c.endsAt && Date.parse(c.endsAt) < now) return { label: "Ended", cls: "bg-line/70 text-ink/70" };
  if (c.usageLimit && c.redemptions >= c.usageLimit) return { label: "Used up", cls: "bg-line/70 text-ink/70" };
  if (c.startsAt && Date.parse(c.startsAt) > now) return { label: "Scheduled", cls: "bg-lilac/60 text-ink" };
  return { label: "Live", cls: "bg-ok-soft text-ok" };
}

function offer(c: Pick<Coupon, "type" | "value">) {
  return c.type === "percent" ? `${c.value}% off` : c.type === "fixed" ? `${money(c.value)} off` : "Free delivery";
}

export function CouponsView({
  coupons,
  products,
  categories,
  now,
  startNew = false,
}: {
  coupons: Coupon[];
  products: Opt[];
  categories: Opt[];
  now: number;
  startNew?: boolean;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(startNew ? "new" : null);
  const label = (ids: string[], list: Opt[]) => ids.map((id) => list.find((x) => x.id === id)?.label ?? id).join(", ");

  return (
    <div className="space-y-4">
      {editing === "new" ? <CouponForm products={products} categories={categories} onClose={() => setEditing(null)} /> : null}

      {coupons.length === 0 ? (
        <div className="rounded-[24px] bg-white px-6 py-10 text-center">
          <p className="font-display text-xl font-bold">No coupons yet</p>
          <p className="mt-1 text-ink/70">Create one to offer a discount or free delivery, then share the code.</p>
          <button type="button" onClick={() => setEditing("new")} className={`${btn.primary} mt-4`}>
            New coupon
          </button>
        </div>
      ) : null}

      <ul className="space-y-4">
        {coupons.map((c) => {
          const st = stateOf(c, now);
          const aov = c.redemptions ? Math.round(c.revenue / c.redemptions) : 0;
          return (
            <li key={c.id} className="rounded-[24px] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg font-bold tracking-wide">{c.code}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${st.cls}`}>{st.label}</span>
                  </p>
                  <p className="mt-0.5 font-semibold">{offer(c)}</p>
                  {c.description ? <p className="text-sm text-ink/65">{c.description}</p> : null}
                </div>
                <button type="button" onClick={() => setEditing(editing === c.id ? null : c.id)} aria-expanded={editing === c.id} className={btn.small}>
                  {editing === c.id ? "Close" : "Edit"}
                </button>
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink/70">
                <li>{c.minSubtotal ? `Orders over ${money(c.minSubtotal)}` : "Any order value"}</li>
                <li>
                  {c.startsAt ? `From ${fmt.date(c.startsAt)}` : "From now"}
                  {c.endsAt ? ` to ${fmt.date(c.endsAt)}` : ", no end date"}
                </li>
                <li>{c.usageLimit ? `${c.usageLimit} uses in total` : "No total limit"}</li>
                <li>{c.perCustomerLimit ? `${c.perCustomerLimit} per customer` : "No per-customer limit"}</li>
                <li>
                  {c.productIds.length
                    ? `Only: ${label(c.productIds, products)}`
                    : c.categoryIds.length
                      ? `Only: ${label(c.categoryIds, categories)}`
                      : "Whole store"}
                </li>
              </ul>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">
                {[
                  ["Used", String(c.redemptions)],
                  ["Customers", String(c.customers)],
                  ["Given away", money(c.discountGiven)],
                  ["Revenue", money(c.revenue)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-sm text-ink/60">{k}</dt>
                    <dd className="font-display text-xl font-bold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[15px] text-ink/80">
                {c.redemptions
                  ? `Brought in ${money(c.revenue)} from ${c.redemptions} ${c.redemptions === 1 ? "order" : "orders"} (${money(aov)} each on average) ${c.discountGiven ? `for ${money(c.discountGiven)} given away: ${money(Math.round((c.revenue / c.discountGiven) * 100))} of sales per £1 of discount.` : "and gave nothing away: these orders already qualified for the discount, so the code made no difference."}`
                  : st.label === "Scheduled"
                    ? "Not started yet, so no uses."
                    : "Not used yet. If it's live, check customers can find the code."}
              </p>
              {editing === c.id ? (
                <div className="mt-4 border-t border-line pt-4">
                  <CouponForm initial={c} products={products} categories={categories} onClose={() => setEditing(null)} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

function CouponForm({ initial, products, categories, onClose }: { initial?: Coupon; products: Opt[]; categories: Opt[]; onClose: () => void }) {
  const s = useAdminSubmit(submitCoupon);
  const del = useAdminSubmit(submitCouponDelete);
  const [f, setF] = useState({
    code: initial?.code ?? "",
    description: initial?.description ?? "",
    type: initial?.type ?? ("percent" as Coupon["type"]),
    value: initial ? (initial.type === "fixed" ? toPounds(initial.value) : String(initial.value)) : "",
    minSubtotal: initial?.minSubtotal ? toPounds(initial.minSubtotal) : "",
    startsAt: day(initial?.startsAt ?? null),
    endsAt: day(initial?.endsAt ?? null),
    usageLimit: initial?.usageLimit ? String(initial.usageLimit) : "",
    perCustomerLimit: initial?.perCustomerLimit ? String(initial.perCustomerLimit) : "",
    scope: initial?.productIds.length ? "products" : initial?.categoryIds.length ? "categories" : "all",
    productIds: initial?.productIds ?? [],
    categoryIds: initial?.categoryIds ?? [],
    active: initial?.active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [snapshot] = useState(() => JSON.stringify(f));
  useUnsavedGuard(JSON.stringify(f) !== snapshot && s.state.kind !== "done");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const toggleIn = (k: "productIds" | "categoryIds", id: string) => set(k, f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id]);
  const uid = initial?.id ?? "new";

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Enter in the code field while a delete waits for its code confirms the delete, not a save.
    if (initial && del.needsCode) return void del.run({ id: initial.id });
    const err: Record<string, string> = {};
    const code = f.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) err.code = "3–40 letters, numbers, - or _.";
    let value = 0;
    if (f.type === "percent") {
      value = Number(f.value);
      if (!Number.isInteger(value) || value < 1 || value > 100) err.value = "A whole percentage from 1 to 100.";
    } else if (f.type === "fixed") {
      const m = fromPounds(f.value);
      if (m === null || m <= 0) err.value = "An amount like 5.00.";
      else value = m;
    }
    const min = f.minSubtotal.trim() ? fromPounds(f.minSubtotal) : 0;
    if (min === null) err.minSubtotal = "An amount like 20.00, or leave empty.";
    if (f.startsAt && f.endsAt && f.startsAt > f.endsAt) err.endsAt = "The end date must be after the start.";
    const lim = (v: string, k: string) => {
      if (!v.trim()) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) err[k] = "A whole number, 1 or more, or leave empty.";
      return n;
    };
    const usageLimit = lim(f.usageLimit, "usageLimit");
    const perCustomerLimit = lim(f.perCustomerLimit, "perCustomerLimit");
    if (f.scope === "products" && !f.productIds.length) err.scope = "Pick at least one product, or choose Whole store.";
    if (f.scope === "categories" && !f.categoryIds.length) err.scope = "Pick at least one category, or choose Whole store.";
    setErrors(err);
    if (Object.keys(err).length) return s.reset();
    s.run({
      id: initial?.id,
      code,
      description: f.description.trim() || null,
      type: f.type,
      value,
      minSubtotal: min ?? 0,
      startsAt: f.startsAt ? `${f.startsAt}T00:00:00.000Z` : null,
      endsAt: f.endsAt ? `${f.endsAt}T23:59:59.000Z` : null,
      usageLimit,
      perCustomerLimit,
      productIds: f.scope === "products" ? f.productIds : [],
      categoryIds: f.scope === "categories" ? f.categoryIds : [],
      active: f.active,
    });
  }

  return (
    <form noValidate onSubmit={onSubmit} className={initial ? "" : "animate-fade rounded-[24px] border-2 border-ink bg-white p-5 sm:p-6"}>
      {!initial ? <h2 className="mb-4 font-display text-xl font-bold tracking-[-0.02em]">New coupon</h2> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" hint="Customers type this at checkout." error={errors.code}>
          {(a) => (
            <input
              {...a}
              value={f.code}
              onChange={(e) => set("code", e.target.value.toUpperCase())}
              autoComplete="off"
              spellCheck={false}
              className={`${input} font-mono uppercase`}
            />
          )}
        </Field>
        <Field label="Description (only you see it)">
          {(a) => <input {...a} value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={200} className={input} />}
        </Field>
      </div>

      <fieldset className="mt-4">
        <legend className="mb-1 text-sm font-semibold">Discount</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
          {(
            [
              ["percent", "Percentage off"],
              ["fixed", "Fixed amount off"],
              ["free_shipping", "Free delivery"],
            ] as const
          ).map(([v, l]) => (
            <label key={v} className="flex items-center gap-2">
              <input type="radio" name={`type-${uid}`} checked={f.type === v} onChange={() => set("type", v)} className="h-5 w-5 accent-brand" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        {f.type !== "free_shipping" ? (
          <Field label={f.type === "percent" ? "Percent off" : "Amount off (£)"} error={errors.value}>
            {(a) => (
              <input
                {...a}
                inputMode="decimal"
                value={f.value}
                onChange={(e) => set("value", e.target.value)}
                placeholder={f.type === "percent" ? "10" : "5.00"}
                className={input}
              />
            )}
          </Field>
        ) : null}
        <Field label="Minimum order (£)" hint="Empty = any order." error={errors.minSubtotal}>
          {(a) => <input {...a} inputMode="decimal" value={f.minSubtotal} onChange={(e) => set("minSubtotal", e.target.value)} className={input} />}
        </Field>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Starts" hint="Empty = now.">
          {(a) => <input {...a} type="date" value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} className={input} />}
        </Field>
        <Field label="Ends" hint="Empty = no end." error={errors.endsAt}>
          {(a) => <input {...a} type="date" value={f.endsAt} onChange={(e) => set("endsAt", e.target.value)} className={input} />}
        </Field>
        <Field label="Total uses" hint="Empty = unlimited." error={errors.usageLimit}>
          {(a) => <input {...a} inputMode="numeric" value={f.usageLimit} onChange={(e) => set("usageLimit", e.target.value)} className={input} />}
        </Field>
        <Field label="Uses per customer" hint="Empty = unlimited." error={errors.perCustomerLimit}>
          {(a) => <input {...a} inputMode="numeric" value={f.perCustomerLimit} onChange={(e) => set("perCustomerLimit", e.target.value)} className={input} />}
        </Field>
      </div>

      <fieldset className="mt-4">
        <legend className="mb-1 text-sm font-semibold">Applies to</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
          {(
            [
              ["all", "Whole store"],
              ["categories", "Some categories"],
              ["products", "Some products"],
            ] as const
          ).map(([v, l]) => (
            <label key={v} className="flex items-center gap-2">
              <input type="radio" name={`scope-${uid}`} checked={f.scope === v} onChange={() => set("scope", v)} className="h-5 w-5 accent-brand" />
              {l}
            </label>
          ))}
        </div>
        {f.scope !== "all" ? (
          <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto rounded-2xl bg-surface p-3 sm:grid-cols-2">
            {(f.scope === "products" ? products : categories).map((o) => (
              <label key={o.id} className="flex items-center gap-2 text-[15px]">
                <input
                  type="checkbox"
                  checked={(f.scope === "products" ? f.productIds : f.categoryIds).includes(o.id)}
                  onChange={() => toggleIn(f.scope === "products" ? "productIds" : "categoryIds", o.id)}
                  className="h-5 w-5 shrink-0 accent-brand"
                />
                <span className="min-w-0 truncate">{o.label}</span>
              </label>
            ))}
          </div>
        ) : null}
        {errors.scope ? <p className="mt-1 text-sm font-semibold text-alert-ink">{errors.scope}</p> : null}
      </fieldset>

      <div className="mt-4 rounded-2xl bg-surface p-4">
        <Toggle
          checked={f.active}
          onChange={(v) => set("active", v)}
          label="Coupon is on"
          hint="Switch off to stop new uses straight away. Past orders keep their discount."
        />
      </div>

      <SubmitFeedback s={s} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={s.pending} className={btn.primary}>
          {s.pending ? "Saving…" : initial ? "Save coupon" : "Create coupon"}
        </button>
        <button type="button" onClick={onClose} className={btn.secondary}>
          Cancel
        </button>
        {initial ? (
          del.needsCode ? (
            <button type="button" disabled={del.pending} onClick={() => del.run({ id: initial.id })} className={`${btn.danger} sm:ml-auto`}>
              Confirm with code
            </button>
          ) : (
            <ConfirmButton
              label={initial.redemptions ? "Switch off for good" : "Delete coupon"}
              title={initial.redemptions ? `Switch off ${initial.code}?` : `Delete ${initial.code}?`}
              body={
                initial.redemptions ? (
                  <p>
                    It has been used {initial.redemptions} times, so it is switched off rather than deleted: customers can&apos;t use it any more, and reports
                    keep its history.
                  </p>
                ) : (
                  <p>The code stops working at once and is removed. It has never been used. This can&apos;t be undone.</p>
                )
              }
              confirmLabel={initial.redemptions ? "Switch it off" : "Delete coupon"}
              disabled={del.pending}
              onConfirm={() => del.run({ id: initial.id })}
              className={`${btn.danger} sm:ml-auto`}
            />
          )
        ) : null}
      </div>
      {initial ? <SubmitFeedback s={del} /> : null}
    </form>
  );
}
