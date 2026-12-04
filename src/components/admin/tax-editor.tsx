"use client";

import { useState } from "react";
import { ConfirmButton } from "./confirm";
import { Field, SubmitFeedback, Toggle, useAdminSubmit, useUnsavedGuard } from "./form-kit";
import { submitTaxRate, submitTaxRateDelete, submitTaxSettings } from "./submit";
import { Panel, btn, input } from "./ui";
import { money } from "./format";

type Settings = { enabled: boolean; pricesIncludeTax: boolean; taxShipping: boolean };
type Rate = { id: string; country: string; region: string | null; name: string; rateBps: number };

const pctOf = (bps: number) => `${(bps / 100).toLocaleString("en-GB", { maximumFractionDigits: 2 })}%`;

export function TaxEditor({ settings, rates }: { settings: Settings; rates: Rate[] }) {
  const s = useAdminSubmit(submitTaxSettings);
  const [st, setSt] = useState(settings);
  const changed = st.enabled !== settings.enabled || st.pricesIncludeTax !== settings.pricesIncludeTax || st.taxShipping !== settings.taxShipping;
  useUnsavedGuard(changed && s.state.kind !== "done");
  const example = rates.find((r) => r.country === "GB" && !r.region) ?? rates[0];
  const price = 2400;

  let exampleText = "";
  if (example && st.enabled) {
    const rate = example.rateBps / 10_000;
    exampleText = st.pricesIncludeTax
      ? `A product priced ${money(price)} shows ${money(price)}; ${money(Math.round(price - price / (1 + rate)))} of it is ${example.name} (${pctOf(example.rateBps)}, ${example.country}).`
      : `A product priced ${money(price)} shows ${money(price)}, and checkout adds ${money(Math.round(price * rate))} ${example.name} (${example.country}).`;
  } else if (!st.enabled) exampleText = "No tax is added or shown at checkout.";

  return (
    <div className="space-y-6">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          s.run(st);
        }}
      >
        <Panel title="How tax works">
          <div className="space-y-4">
            <Toggle
              checked={st.enabled}
              onChange={(v) => setSt((x) => ({ ...x, enabled: v }))}
              label="Charge tax"
              hint="Off: no tax at checkout, whatever the rates below say."
            />
            <fieldset disabled={!st.enabled} className="disabled:opacity-50">
              <legend className="mb-1 font-semibold">Prices in the store are</legend>
              <div className="flex flex-col gap-2 text-[15px]">
                <label className="flex items-start gap-2">
                  <input
                    type="radio"
                    name="incl"
                    checked={st.pricesIncludeTax}
                    onChange={() => setSt((x) => ({ ...x, pricesIncludeTax: true }))}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                  />
                  <span>
                    <span className="font-semibold">Including tax</span> (UK style: the price shown is what customers pay)
                  </span>
                </label>
                <label className="flex items-start gap-2">
                  <input
                    type="radio"
                    name="incl"
                    checked={!st.pricesIncludeTax}
                    onChange={() => setSt((x) => ({ ...x, pricesIncludeTax: false }))}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                  />
                  <span>
                    <span className="font-semibold">Before tax</span> (tax is added at checkout)
                  </span>
                </label>
              </div>
            </fieldset>
            <Toggle
              disabled={!st.enabled}
              checked={st.taxShipping}
              onChange={(v) => setSt((x) => ({ ...x, taxShipping: v }))}
              label="Tax delivery charges too"
            />
            {exampleText ? <p className="rounded-2xl bg-surface px-4 py-3 text-[15px]">{exampleText}</p> : null}
          </div>
          <SubmitFeedback s={s} />
          <button type="submit" disabled={!changed || s.pending} className={`${btn.primary} mt-4`}>
            Save
          </button>
        </Panel>
      </form>

      <Panel title="Rates" action={<span className="text-sm text-ink/60">Most specific wins: a region rate beats its country rate</span>}>
        <ul className="divide-y divide-line">
          {rates.map((r) => (
            <RateRow key={r.id} r={r} />
          ))}
        </ul>
        {!rates.length ? <p className="text-ink/70">No rates yet: with tax on, countries without a rate pay no tax.</p> : null}
        <div className="mt-4 border-t border-line pt-4">
          <h3 className="mb-2 font-semibold">Add or update a rate</h3>
          <RateForm />
        </div>
      </Panel>
    </div>
  );
}

function RateRow({ r }: { r: Rate }) {
  const del = useAdminSubmit(submitTaxRateDelete);
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <span className="font-mono font-bold">{r.country}</span>
          {r.region ? <span className="font-mono"> · {r.region}</span> : <span className="text-ink/60"> · whole country</span>}
          <span className="ml-2 font-semibold">
            {r.name} {pctOf(r.rateBps)}
          </span>
        </p>
        {del.needsCode ? (
          <button type="button" disabled={del.pending} onClick={() => del.run({ id: r.id })} className={`${btn.small} text-alert-ink`}>
            Confirm delete
          </button>
        ) : (
          <ConfirmButton
            label="Delete"
            title={`Delete the ${r.country}${r.region ? ` ${r.region}` : ""} rate?`}
            body={
              <p>
                Orders to {r.region ? `${r.country} ${r.region}` : r.country} will {r.region ? "use the country rate, if there is one" : "pay no tax"} from now
                on. Past orders keep the tax they paid.
              </p>
            }
            confirmLabel="Delete rate"
            disabled={del.pending}
            onConfirm={() => del.run({ id: r.id })}
            className={`${btn.small} text-alert-ink`}
          />
        )}
      </div>
      <SubmitFeedback s={del} />
    </li>
  );
}

function RateForm() {
  const s = useAdminSubmit(submitTaxRate);
  const [f, setF] = useState({ country: "", region: "", name: "VAT", rate: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const err: Record<string, string> = {};
        const country = f.country.trim().toUpperCase();
        if (!/^[A-Z]{2}$/.test(country)) err.country = "Two-letter code, e.g. GB.";
        const rate = Number(f.rate);
        if (!f.rate.trim() || !Number.isFinite(rate) || rate < 0 || rate > 100) err.rate = "A percentage from 0 to 100, e.g. 20.";
        setErrors(err);
        if (Object.keys(err).length) return s.reset();
        s.run({ country, region: f.region.trim() || null, name: f.name.trim() || "Tax", rateBps: Math.round(rate * 100) });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Country" error={errors.country}>
          {(a) => (
            <input
              {...a}
              value={f.country}
              onChange={(e) => setF((x) => ({ ...x, country: e.target.value.toUpperCase().slice(0, 2) }))}
              className={`${input} font-mono uppercase`}
            />
          )}
        </Field>
        <Field label="Region (optional)" hint="e.g. CA. Empty = whole country.">
          {(a) => <input {...a} value={f.region} onChange={(e) => setF((x) => ({ ...x, region: e.target.value }))} maxLength={80} className={input} />}
        </Field>
        <Field label="Name on receipts">
          {(a) => <input {...a} value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} maxLength={40} className={input} />}
        </Field>
        <Field label="Rate (%)" error={errors.rate}>
          {(a) => <input {...a} inputMode="decimal" value={f.rate} onChange={(e) => setF((x) => ({ ...x, rate: e.target.value }))} className={input} />}
        </Field>
      </div>
      <p className="mt-2 text-sm text-ink/60">Saving a country and region that already has a rate replaces it.</p>
      <SubmitFeedback s={s} />
      <button type="submit" disabled={s.pending} className={`${btn.primary} mt-3`}>
        Save rate
      </button>
    </form>
  );
}
