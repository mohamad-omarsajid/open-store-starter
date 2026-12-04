"use client";

import { useState } from "react";
import { ConfirmButton } from "./confirm";
import { Field, SubmitFeedback, Toggle, useAdminSubmit, useUnsavedGuard } from "./form-kit";
import { submitRate, submitRateDelete, submitZone, submitZoneDelete, type RateInput } from "./submit";
import { btn, input } from "./ui";
import { fromPounds, money, toPounds } from "./format";

export type Rate = RateInput & { id: string };
export type Zone = { id: string; name: string; countries: string[]; sort: number; rates: Rate[] };

/** What a rate charges for a parcel of `grams` (weight rates add per started kg). */
export function rateFor(r: Pick<Rate, "type" | "price" | "perKg">, grams: number) {
  return r.type === "flat" ? r.price : r.price + r.perKg * Math.ceil(grams / 1000);
}

function rateSummary(r: Rate) {
  const base = r.type === "flat" ? money(r.price) : `${money(r.price)} + ${money(r.perKg)} per kg`;
  const parts = [base];
  if (r.freeOver !== null) parts.push(`free over ${money(r.freeOver)}`);
  if (r.minWeightGrams || r.maxWeightGrams)
    parts.push(`${r.minWeightGrams ? `${r.minWeightGrams / 1000} kg` : "0"}–${r.maxWeightGrams ? `${r.maxWeightGrams / 1000} kg` : "any"}`);
  if (r.etaDays) parts.push(`${r.etaDays} days`);
  return parts.join(" · ");
}

export function ShippingEditor({ zones, startNew = false }: { zones: Zone[]; startNew?: boolean }) {
  const [adding, setAdding] = useState(startNew);
  return (
    <div className="space-y-5">
      {adding ? (
        <div className="animate-fade rounded-[24px] border-2 border-ink bg-white p-5 sm:p-6">
          <h2 className="mb-3 font-display text-xl font-bold">New zone</h2>
          <ZoneForm onDone={() => setAdding(false)} nextSort={zones.length} />
        </div>
      ) : null}
      {zones.map((z) => (
        <ZoneCard key={z.id} z={z} />
      ))}
      {!zones.length ? (
        <div className="rounded-[24px] bg-white px-6 py-10 text-center">
          <p className="font-display text-xl font-bold">No delivery zones</p>
          <p className="mt-1 text-ink/70">Customers can&apos;t check out until at least one zone covers their country.</p>
          <button type="button" onClick={() => setAdding(true)} className={`${btn.primary} mt-4`}>
            New zone
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ZoneCard({ z }: { z: Zone }) {
  const [editZone, setEditZone] = useState(false);
  const [editRate, setEditRate] = useState<string | "new" | null>(null);
  const del = useAdminSubmit(submitZoneDelete);
  const world = z.countries.includes("*");

  return (
    <section aria-labelledby={`zone-${z.id}`} className="rounded-[24px] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`zone-${z.id}`} className="font-display text-xl font-bold tracking-[-0.02em]">
            {z.name}
          </h2>
          <p className="mt-1 flex flex-wrap gap-1.5">
            {z.countries.map((c) => (
              <span key={c} className="rounded-full bg-surface px-2.5 py-0.5 font-mono text-sm font-semibold">
                {c === "*" ? "Everywhere else" : c}
              </span>
            ))}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" aria-expanded={editZone} onClick={() => setEditZone(!editZone)} className={btn.small}>
            {editZone ? "Close" : "Edit zone"}
          </button>
          {del.needsCode ? (
            <button type="button" disabled={del.pending} onClick={() => del.run({ id: z.id })} className={`${btn.small} text-alert-ink`}>
              Confirm delete
            </button>
          ) : (
            <ConfirmButton
              label="Delete zone"
              title={`Delete ${z.name}?`}
              body={
                <p>
                  Its {z.rates.length} {z.rates.length === 1 ? "rate goes" : "rates go"} too. Customers in{" "}
                  {z.countries.includes("*") ? "countries no other zone lists" : z.countries.join(", ")} can&apos;t check out until another zone covers them.
                  This can&apos;t be undone.
                </p>
              }
              confirmLabel="Delete zone"
              disabled={del.pending}
              onConfirm={() => del.run({ id: z.id })}
              className={`${btn.small} text-alert-ink`}
            />
          )}
        </div>
      </div>
      <SubmitFeedback s={del} />
      {editZone ? (
        <div className="animate-fade mt-4 rounded-2xl bg-surface p-4">
          <ZoneForm z={z} onDone={() => setEditZone(false)} nextSort={z.sort} />
        </div>
      ) : null}
      {world ? <p className="mt-2 text-sm text-ink/65">Used for any country no other zone lists.</p> : null}

      <h3 className="mt-5 text-sm font-bold uppercase tracking-wider text-ink/55">Rates customers can pick</h3>
      <ul className="mt-2 divide-y divide-line">
        {z.rates.map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold">
                  {r.name} {!r.active ? <span className="ml-1 rounded-full bg-line/70 px-2 text-xs font-bold text-ink/70">Off</span> : null}
                </p>
                <p className="text-sm text-ink/70">{rateSummary(r)}</p>
                {r.type === "weight" ? (
                  <p className="text-sm text-ink/60">
                    A 1 kg parcel costs {money(rateFor(r, 1000))}; 5 kg costs {money(rateFor(r, 5000))}.
                  </p>
                ) : null}
              </div>
              <button type="button" aria-expanded={editRate === r.id} onClick={() => setEditRate(editRate === r.id ? null : r.id)} className={btn.small}>
                {editRate === r.id ? "Close" : "Edit"}
              </button>
            </div>
            {editRate === r.id ? (
              <div className="animate-fade mt-3 rounded-2xl bg-surface p-4">
                <RateForm zoneId={z.id} r={r} onDone={() => setEditRate(null)} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {!z.rates.length ? <p className="py-2 text-ink/65">No rates yet, so customers in this zone can&apos;t check out.</p> : null}
      {editRate === "new" ? (
        <div className="animate-fade mt-2 rounded-2xl bg-surface p-4">
          <RateForm zoneId={z.id} onDone={() => setEditRate(null)} nextSort={z.rates.length} />
        </div>
      ) : (
        <button type="button" onClick={() => setEditRate("new")} className={`${btn.small} mt-2`}>
          + Add rate
        </button>
      )}
    </section>
  );
}

function ZoneForm({ z, onDone, nextSort }: { z?: Zone; onDone: () => void; nextSort: number }) {
  const s = useAdminSubmit(submitZone);
  const [name, setName] = useState(z?.name ?? "");
  const [countries, setCountries] = useState(z?.countries.join(", ") ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  useUnsavedGuard((name !== (z?.name ?? "") || countries !== (z?.countries.join(", ") ?? "")) && s.state.kind !== "done");
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const list = countries
          .split(",")
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean);
        const err: Record<string, string> = {};
        if (!name.trim()) err.name = "Give the zone a name.";
        if (!list.length || !list.every((c) => /^([A-Z]{2}|\*)$/.test(c)))
          err.countries = "Two-letter country codes separated by commas, or * for everywhere else.";
        setErrors(err);
        if (Object.keys(err).length) return s.reset();
        s.run({ id: z?.id, name: name.trim(), countries: [...new Set(list)], sort: nextSort });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Zone name" error={errors.name}>
          {(a) => <input {...a} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={input} />}
        </Field>
        <Field label="Countries" hint="e.g. GB, IE. Use * for everywhere else." error={errors.countries}>
          {(a) => (
            <input {...a} value={countries} onChange={(e) => setCountries(e.target.value)} spellCheck={false} className={`${input} font-mono uppercase`} />
          )}
        </Field>
      </div>
      <SubmitFeedback s={s} />
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={s.pending} className={btn.primary}>
          Save zone
        </button>
        <button type="button" onClick={onDone} className={btn.secondary}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function RateForm({ zoneId, r, onDone, nextSort = 0 }: { zoneId: string; r?: Rate; onDone: () => void; nextSort?: number }) {
  const s = useAdminSubmit(submitRate);
  const del = useAdminSubmit(submitRateDelete);
  const [f, setF] = useState({
    name: r?.name ?? "",
    type: r?.type ?? ("flat" as Rate["type"]),
    price: r ? toPounds(r.price) : "",
    perKg: r?.perKg ? toPounds(r.perKg) : "",
    freeOver: r?.freeOver !== null && r?.freeOver !== undefined ? toPounds(r.freeOver) : "",
    minKg: r?.minWeightGrams ? String(r.minWeightGrams / 1000) : "",
    maxKg: r?.maxWeightGrams ? String(r.maxWeightGrams / 1000) : "",
    eta: r?.etaDays ?? "",
    active: r?.active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [snapshot] = useState(() => JSON.stringify(f));
  useUnsavedGuard(JSON.stringify(f) !== snapshot && s.state.kind !== "done");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const uid = r?.id ?? `new-${zoneId}`;

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Enter in the code field while a delete waits for its code confirms the delete, not a save.
    if (r && del.needsCode) return void del.run({ id: r.id });
    const err: Record<string, string> = {};
    if (!f.name.trim()) err.name = "Name it as customers will see it.";
    const price = fromPounds(f.price);
    if (price === null) err.price = "An amount like 3.95 (0 for free).";
    const perKg = f.type === "weight" ? (f.perKg.trim() ? fromPounds(f.perKg) : 0) : 0;
    if (perKg === null) err.perKg = "An amount like 0.50.";
    const freeOver = f.freeOver.trim() ? fromPounds(f.freeOver) : null;
    if (f.freeOver.trim() && freeOver === null) err.freeOver = "An amount like 35.00, or leave empty.";
    const kg = (v: string, k: string) => {
      if (!v.trim()) return null;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) {
        err[k] = "Kilograms, e.g. 2.5.";
        return null;
      }
      return Math.round(n * 1000);
    };
    const minW = kg(f.minKg, "minKg");
    const maxW = kg(f.maxKg, "maxKg");
    if (minW !== null && maxW !== null && minW >= maxW) err.maxKg = "Must be above the minimum.";
    setErrors(err);
    if (Object.keys(err).length) return s.reset();
    s.run({
      id: r?.id,
      zoneId,
      name: f.name.trim(),
      type: f.type,
      price: price!,
      perKg: perKg ?? 0,
      freeOver,
      minWeightGrams: minW,
      maxWeightGrams: maxW,
      etaDays: f.eta.trim() || null,
      active: f.active,
      sort: r?.sort ?? nextSort,
    });
  }

  const preview = fromPounds(f.price) !== null && (f.type === "flat" || fromPounds(f.perKg || "0") !== null);

  return (
    <form noValidate onSubmit={onSubmit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name shown at checkout" error={errors.name}>
          {(a) => <input {...a} value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} className={input} />}
        </Field>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Price is</legend>
          <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
            <label className="flex items-center gap-2">
              <input type="radio" name={`rtype-${uid}`} checked={f.type === "flat"} onChange={() => set("type", "flat")} className="h-5 w-5 accent-brand" />
              Flat
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name={`rtype-${uid}`} checked={f.type === "weight"} onChange={() => set("type", "weight")} className="h-5 w-5 accent-brand" />
              By weight
            </label>
          </div>
        </fieldset>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Field label={f.type === "flat" ? "Price (£)" : "Base price (£)"} error={errors.price}>
          {(a) => <input {...a} inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} className={input} />}
        </Field>
        {f.type === "weight" ? (
          <Field label="Per started kg (£)" error={errors.perKg}>
            {(a) => <input {...a} inputMode="decimal" value={f.perKg} onChange={(e) => set("perKg", e.target.value)} className={input} />}
          </Field>
        ) : null}
        <Field label="Free over (£)" hint="Empty = never free." error={errors.freeOver}>
          {(a) => <input {...a} inputMode="decimal" value={f.freeOver} onChange={(e) => set("freeOver", e.target.value)} className={input} />}
        </Field>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Field label="Min weight (kg)" error={errors.minKg}>
          {(a) => <input {...a} inputMode="decimal" value={f.minKg} onChange={(e) => set("minKg", e.target.value)} className={input} />}
        </Field>
        <Field label="Max weight (kg)" hint="Heavier parcels can't use it." error={errors.maxKg}>
          {(a) => <input {...a} inputMode="decimal" value={f.maxKg} onChange={(e) => set("maxKg", e.target.value)} className={input} />}
        </Field>
        <Field label="Delivery time (days)" hint="e.g. 2-3">
          {(a) => <input {...a} value={f.eta} onChange={(e) => set("eta", e.target.value)} maxLength={20} className={input} />}
        </Field>
      </div>
      {f.type === "weight" && preview ? (
        <p className="mt-3 text-sm text-ink/70" aria-live="polite">
          {[1, 2, 5, 10]
            .map((k) => `${k} kg: ${money(rateFor({ type: "weight", price: fromPounds(f.price)!, perKg: fromPounds(f.perKg || "0")! }, k * 1000))}`)
            .join(" · ")}
        </p>
      ) : null}
      <div className="mt-4">
        <Toggle checked={f.active} onChange={(v) => set("active", v)} label="Offer this rate" />
      </div>
      <SubmitFeedback s={s} />
      {r ? <SubmitFeedback s={del} /> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={s.pending} className={btn.primary}>
          Save rate
        </button>
        <button type="button" onClick={onDone} className={btn.secondary}>
          Cancel
        </button>
        {r ? (
          del.needsCode ? (
            <button type="button" disabled={del.pending} onClick={() => del.run({ id: r.id })} className={`${btn.danger} sm:ml-auto`}>
              Confirm delete
            </button>
          ) : (
            <ConfirmButton
              label="Delete rate"
              title={`Delete “${r.name}”?`}
              body={<p>Customers in this zone can no longer choose it at checkout. Orders that already used it are not affected.</p>}
              confirmLabel="Delete rate"
              disabled={del.pending}
              onConfirm={() => del.run({ id: r.id })}
              className={`${btn.danger} sm:ml-auto`}
            />
          )
        ) : null}
      </div>
    </form>
  );
}
