"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { PaymentProviderView, ManualMethodView } from "./data";
import { ConfirmButton } from "./confirm";
import { Field, Notice, SubmitFeedback, Toggle, useAdminMode, useAdminSubmit, useUnsavedGuard } from "./form-kit";
import { Setup } from "./two-factor";
import { a } from "./strings";
import {
  submitDeleteManualMethod,
  submitDisableTwoFactor,
  submitEmailTemplates,
  submitMaintenance,
  submitManualMethod,
  submitPaymentProvider,
  submitStoreSettings,
} from "./submit";
import { Panel, btn, input } from "./ui";
import { fmt } from "./format";

type StoreS = { name: string; supportEmail: string; contactPhone: string; address: string; country: string };
type CurrencyS = { base: string; currencies: Record<string, { label: string; locale: string; rate: number }> };

type Props = {
  maintenance: { enabled: boolean; message: string };
  security: { adminTotpRequired: boolean; stepUpFreshMinutes: number };
  totp: { enabled: boolean; required: boolean; verifiedAt: string | null; backupCodesLeft: number };
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ------------------------------------------------------------------ general

/** Contact details (emails, invoices) and currencies. Name and logo live in Appearance → Brand. */
export function GeneralForm({ store, currency }: { store: StoreS; currency: CurrencyS }) {
  const s = useAdminSubmit(submitStoreSettings);
  const initial = { supportEmail: store.supportEmail, contactPhone: store.contactPhone, address: store.address, country: store.country };
  const [st, setSt] = useState(initial);
  const initialRates = Object.fromEntries(Object.entries(currency.currencies).map(([c, v]) => [c, String(v.rate)]));
  const [rates, setRates] = useState(initialRates);
  const [enabled, setEnabled] = useState(() => Object.fromEntries(Object.keys(currency.currencies).map((c) => [c, true])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof st, v: string) => setSt((x) => ({ ...x, [k]: v }));
  const dirty =
    JSON.stringify(st) !== JSON.stringify(initial) || JSON.stringify(rates) !== JSON.stringify(initialRates) || Object.values(enabled).some((v) => !v);
  useUnsavedGuard(dirty && s.state.kind !== "done");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!EMAIL.test(st.supportEmail.trim())) err.supportEmail = "Enter an email like help@yourstore.com.";
    if (!/^[A-Z]{2}$/.test(st.country)) err.country = "Two-letter code, e.g. GB.";
    for (const [c, r] of Object.entries(rates)) {
      if (c === currency.base) continue;
      const n = Number(r);
      if (!r || !Number.isFinite(n) || n <= 0) err[`rate.${c}`] = "A positive number";
    }
    setErrors(err);
    if (Object.keys(err).length) return s.reset();
    s.run({
      store: { ...st, supportEmail: st.supportEmail.trim() },
      currency: {
        base: currency.base,
        currencies: Object.fromEntries(
          Object.entries(currency.currencies)
            .filter(([c]) => enabled[c] || c === currency.base)
            .map(([c, v]) => [c, { ...v, rate: c === currency.base ? 1 : Number(rates[c]) }]),
        ),
      },
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Panel title="Contact details">
        <p className="-mt-2 mb-4 text-[15px] text-ink/70">
          Used in order emails and on invoices. The store name{store.name ? ` (“${store.name}”)` : ""} is one value shared by the shop, emails and invoices:
          change it, the tagline and the logo in{" "}
          <Link href="/admin/appearance/brand" className="rounded font-semibold underline underline-offset-4">
            Appearance → Brand
          </Link>
          .
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Support email" hint="Customers reply to this address." error={errors.supportEmail}>
            {(a) => (
              <input {...a} type="email" value={st.supportEmail} onChange={(e) => set("supportEmail", e.target.value)} autoComplete="off" className={input} />
            )}
          </Field>
          <Field label="Contact phone">
            {(a) => <input {...a} type="tel" value={st.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} maxLength={40} className={input} />}
          </Field>
          <Field label="Business address" hint="Printed on invoices." className="sm:col-span-2">
            {(a) => (
              <textarea {...a} rows={3} value={st.address} onChange={(e) => set("address", e.target.value)} maxLength={400} className={`${input} py-3`} />
            )}
          </Field>
          <Field label="Country" error={errors.country}>
            {(a) => (
              <input
                {...a}
                value={st.country}
                onChange={(e) => set("country", e.target.value.toUpperCase().slice(0, 2))}
                className={`${input} w-24 uppercase`}
              />
            )}
          </Field>
        </div>
      </Panel>

      <Panel title="Currencies">
        <p className="mb-4 text-[15px] text-ink/70">
          Prices are stored in {currency.base}. Shoppers can switch to the others; rates are set by hand, so update them when the exchange rate moves.
        </p>
        <ul className="divide-y divide-line">
          {Object.entries(currency.currencies).map(([c, v]) => (
            <li key={c} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <label className="flex min-w-[8rem] flex-1 items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={c === currency.base || enabled[c]}
                  disabled={c === currency.base}
                  onChange={(e) => setEnabled((x) => ({ ...x, [c]: e.target.checked }))}
                  className="h-5 w-5 accent-brand"
                />
                {v.label}
                {c === currency.base ? <span className="rounded-full bg-brand-soft px-2 text-xs font-bold text-brand-deep">Base</span> : null}
              </label>
              {c === currency.base ? (
                <span className="text-sm text-ink/60">Rate 1</span>
              ) : (
                <Field
                  label={<span className="whitespace-nowrap text-sm font-normal text-ink/70">{`${c} per 1 ${currency.base}`}</span>}
                  error={errors[`rate.${c}`]}
                  className="w-36"
                >
                  {(a) => (
                    <input
                      {...a}
                      inputMode="decimal"
                      value={rates[c]}
                      onChange={(e) => setRates((x) => ({ ...x, [c]: e.target.value }))}
                      className={`${input} w-28`}
                    />
                  )}
                </Field>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <div className="rounded-[24px] bg-white p-5 sm:p-6">
        <SubmitFeedback s={s} />
        <button type="submit" disabled={s.pending} className={`${btn.primary} ${s.state.kind === "idle" ? "" : "mt-3"}`}>
          {s.pending ? "Saving…" : s.needsCode ? "Confirm and save" : "Save contact details and currencies"}
        </button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------------- emails

/**
 * The backend fills placeholders written as double curly braces. Owners never
 * see those: the form shows friendly [tokens] and converts both ways.
 */
const tokens = [
  { code: "{{number}}", label: "[order number]", example: "KSK-10421", button: "Order number" },
  { code: "{{status}}", label: "[order status]", example: "Shipped", button: "Order status" },
  { code: "{{name}}", label: "[customer name]", example: "Chloe", button: "Customer name" },
  { code: "{{store}}", label: "[shop name]", example: "", button: "Shop name" },
] as const;
const toFriendly = (v: string) => tokens.reduce((t, k) => t.split(k.code).join(k.label), v);
const toCodes = (v: string) => tokens.reduce((t, k) => t.split(k.label).join(k.code), v);

export function EmailForm({ initial, storeName }: { initial: { statusSubject: string; footer: string }; storeName: string }) {
  const s = useAdminSubmit(submitEmailTemplates);
  const start = { statusSubject: toFriendly(initial.statusSubject), footer: initial.footer };
  const [mail, setMail] = useState(start);
  const [err, setErr] = useState<string | null>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  useUnsavedGuard(JSON.stringify(mail) !== JSON.stringify(start) && s.state.kind !== "done");
  const example = tokens.reduce((t, k) => t.split(k.label).join(k.code === "{{store}}" ? storeName || "Shop" : k.example), mail.statusSubject);

  function insert(label: string) {
    const el = subjectRef.current;
    const at = el?.selectionStart ?? mail.statusSubject.length;
    const end = el?.selectionEnd ?? at;
    const next = `${mail.statusSubject.slice(0, at)}${label}${mail.statusSubject.slice(end)}`.slice(0, 200);
    setMail((x) => ({ ...x, statusSubject: next }));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + label.length, at + label.length);
    });
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!mail.statusSubject.trim()) return setErr("The subject can't be empty.");
        if (/[{}]/.test(mail.statusSubject)) return setErr("Use the buttons below to add order details instead of typing curly brackets.");
        setErr(null);
        s.run({ statusSubject: toCodes(mail.statusSubject.trim()), footer: mail.footer });
      }}
    >
      <Panel title="Order status emails">
        <div className="grid gap-4">
          <Field label="Subject" hint="The words in square brackets are filled in for each order. Add them with the buttons below." error={err}>
            {(a) => (
              <input
                {...a}
                ref={subjectRef}
                value={mail.statusSubject}
                onChange={(e) => setMail((x) => ({ ...x, statusSubject: e.target.value }))}
                maxLength={200}
                className={input}
              />
            )}
          </Field>
          <div className="-mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Add order details to the subject">
            <span className="text-sm font-semibold text-ink/65">Add:</span>
            {tokens.map((k) => (
              <button key={k.code} type="button" onClick={() => insert(k.label)} className={btn.small}>
                + {k.button}
              </button>
            ))}
          </div>
          <p className="text-sm text-ink/65">
            Example: <span className="font-semibold text-ink">{example}</span>
          </p>
          <Field label="Footer" hint="Added to the end of every order email.">
            {(a) => (
              <textarea
                {...a}
                rows={4}
                value={mail.footer}
                onChange={(e) => setMail((x) => ({ ...x, footer: e.target.value }))}
                maxLength={1000}
                className={`${input} py-3`}
              />
            )}
          </Field>
        </div>
        <SubmitFeedback s={s} />
        <button type="submit" disabled={s.pending} className={`${btn.primary} mt-4`}>
          {s.needsCode ? "Confirm and save" : "Save email templates"}
        </button>
      </Panel>
    </form>
  );
}

// -------------------------------------------------------------- maintenance

export function MaintenanceForm({ initial }: { initial: Props["maintenance"] }) {
  const s = useAdminSubmit(submitMaintenance);
  const [on, setOn] = useState(initial.enabled);
  const [msg, setMsg] = useState(initial.message);
  const changed = on !== initial.enabled || msg !== initial.message;
  useUnsavedGuard(changed && s.state.kind !== "done");
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        s.run({ enabled: on, message: msg.trim() });
      }}
    >
      <Panel title="Maintenance mode">
        <Toggle
          checked={on}
          onChange={(v) => {
            setOn(v);
            s.reset();
          }}
          label="Close the store for maintenance"
          hint="Every shop page then shows a maintenance page with your message (with a 503 status, so search engines come back later). You, signed in as the admin, can still browse the shop and use the admin."
        />
        <a
          href="/maintenance"
          target="_blank"
          rel="noopener"
          className="mt-3 inline-flex items-center gap-1 rounded text-sm font-semibold underline underline-offset-4"
        >
          Preview the maintenance page
        </a>
        {on ? (
          <p className="animate-fade mt-3 rounded-2xl bg-accent-soft px-4 py-3 text-[15px] font-medium">
            While this is on, nobody can browse or buy. Turn it off as soon as you&apos;re done.
          </p>
        ) : null}
        <Field label="Message shown to shoppers" className="mt-4">
          {(a) => <textarea {...a} rows={2} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={400} className={`${input} py-3`} />}
        </Field>
        <SubmitFeedback s={s} />
        <div className="mt-3">
          {on && !initial.enabled && !s.needsCode ? (
            <ConfirmButton
              label="Close the store"
              title="Close the store now?"
              body={
                <p>Shoppers will only see your message: nobody can browse, add to bag or check out until you reopen. Orders already placed are not affected.</p>
              }
              confirmLabel="Close the store"
              disabled={s.pending}
              onConfirm={() => s.run({ enabled: true, message: msg.trim() })}
              className={btn.primary}
            />
          ) : (
            <button type="submit" disabled={!changed || s.pending} className={btn.primary}>
              {s.needsCode ? "Confirm" : !on && initial.enabled ? "Reopen the store" : "Save message"}
            </button>
          )}
        </div>
      </Panel>
    </form>
  );
}

// ----------------------------------------------------------------- security

export function SecuritySection({ totp, security }: Pick<Props, "totp" | "security">) {
  const mode = useAdminMode();
  const s = useAdminSubmit(submitDisableTwoFactor);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <Panel title="Authenticator code (optional extra)">
      <div className="flex flex-wrap items-start gap-3">
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${totp.enabled ? "bg-ok-soft text-ok" : "bg-alert-ink text-white"}`}>
          {totp.enabled ? "On" : "Off"}
        </span>
        <div className="min-w-0 flex-1 text-[15px] text-ink/75">
          {totp.enabled ? (
            <>
              <p>
                Signing in to the admin needs a code from your authenticator app. Refunds, keys and settings ask again after {security.stepUpFreshMinutes}{" "}
                minutes.
              </p>
              <p className="mt-1 text-sm text-ink/60">
                Last code entered {totp.verifiedAt ? fmt.dateTime(totp.verifiedAt) : "never"} · {totp.backupCodesLeft} backup codes left
                {totp.backupCodesLeft <= 3 ? " (make new ones soon)" : ""}
              </p>
            </>
          ) : (
            <>
              <p>Optional: also ask for a 6-digit code from an authenticator app at sign-in, on top of the admin password.</p>
              {mode === "live" ? <Setup /> : <Notice tone="info">{a.previewSave}</Notice>}
            </>
          )}
        </div>
      </div>

      {totp.enabled ? (
        open ? (
          <form
            noValidate
            className="animate-fade mt-4 space-y-3 rounded-2xl border-2 border-alert-ink/30 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              const c = code.replace(/\s/g, "");
              if (!/^\d{6}$/.test(c)) return setErr("Enter the 6 digits from your authenticator app.");
              if (!understood) return setErr("Tick the box to confirm you understand the risk.");
              setErr(null);
              s.run({ code: c });
            }}
          >
            <p className="font-semibold text-alert-ink">Turning two-factor off makes the admin much easier to break into.</p>
            <p className="text-[15px] text-ink/75">
              It needs a current code from your app. Afterwards only the admin password protects refunds, payment keys and customer data.
            </p>
            <Field label="Code from your authenticator app" error={err && err.includes("digits") ? err : null}>
              {(a) => (
                <input
                  {...a}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className={`${input} max-w-[12rem] font-mono tracking-[0.3em]`}
                />
              )}
            </Field>
            <label className="flex items-start gap-2 text-[15px]">
              <input
                type="checkbox"
                checked={understood}
                onChange={(e) => setUnderstood(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-alert-ink"
              />
              I understand the admin will be protected by the admin password only.
            </label>
            {err && !err.includes("digits") ? <p className="text-sm font-semibold text-alert-ink">{err}</p> : null}
            <SubmitFeedback s={s} />
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={s.pending} className={btn.danger}>
                Turn two-factor off
              </button>
              <button type="button" onClick={() => setOpen(false)} className={btn.secondary}>
                Keep it on
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className={`${btn.danger} mt-4`}>
            Turn off…
          </button>
        )
      ) : null}
    </Panel>
  );
}

// ----------------------------------------------------------------- payments

export function ProviderForm({ provider }: { provider: PaymentProviderView }) {
  const s = useAdminSubmit(submitPaymentProvider);
  const [enabled, setEnabled] = useState(provider.enabled);
  const initialOf = (f: PaymentProviderView["fields"][number]) =>
    f.type === "secret" ? "" : Array.isArray(f.value) ? f.value.join(", ") : f.value == null ? "" : String(f.value);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(provider.fields.map((f) => [f.key, initialOf(f)])));
  const [errors, setErrors] = useState<Record<string, string>>({});

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err: Record<string, string> = {};
    for (const f of provider.fields) {
      const v = values[f.key].trim();
      if (enabled && f.required && !v && !(f.type === "secret" && f.set)) err[f.key] = "Required while this gateway is on.";
      if (f.type === "number" && v && !/^\d+$/.test(v)) err[f.key] = "A whole number.";
      if (f.type === "countries" && v && !v.split(",").every((c) => /^[A-Za-z]{2}$/.test(c.trim()))) err[f.key] = "Two-letter codes separated by commas.";
    }
    setErrors(err);
    if (Object.keys(err).length) return s.reset();
    // Only send what the admin changed: an untouched field keeps its saved (or environment) value,
    // and an empty secret keeps the saved key.
    const out: Record<string, unknown> = {};
    for (const f of provider.fields) {
      const v = values[f.key].trim();
      if (f.type === "secret") {
        if (v) out[f.key] = v;
      } else if (v !== initialOf(f).trim()) out[f.key] = v;
    }
    s.run({ id: provider.id, enabled, values: out });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-[24px] bg-white p-5 sm:p-6">
      <Toggle
        checked={enabled}
        onChange={setEnabled}
        label={<span className="font-display text-xl font-bold tracking-[-0.02em]">{provider.name}</span>}
        hint={provider.description}
      />
      <ProviderStatus provider={provider} />
      {provider.setupHelp ? (
        <details className="mt-3 rounded-2xl bg-surface px-4 py-3 text-[15px]">
          <summary className="cursor-pointer font-semibold">Where do I get these keys?</summary>
          <p className="mt-2 text-ink/75">{provider.setupHelp.steps}</p>
          <a href={provider.setupHelp.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold underline underline-offset-4">
            Open {provider.setupHelp.label} ↗
          </a>
        </details>
      ) : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {provider.fields.map((f) => (
          <Field
            key={f.key}
            label={f.label}
            error={errors[f.key]}
            hint={
              f.type === "secret"
                ? f.set
                  ? `Saved: ${f.hint ?? "••••"}${f.source === "env" ? " (from the server environment)" : ""}. Leave empty to keep it.`
                  : "Not set."
                : f.source === "env"
                  ? "From the server environment; a value here overrides it."
                  : f.help
            }
            className={f.type === "text" && f.key === "instructions" ? "sm:col-span-2" : ""}
          >
            {(a) =>
              f.type === "select" ? (
                <select {...a} value={values[f.key]} onChange={(e) => setValues((x) => ({ ...x, [f.key]: e.target.value }))} className={input}>
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input
                  {...a}
                  type={f.type === "secret" ? "password" : "text"}
                  inputMode={f.type === "number" ? "numeric" : undefined}
                  autoComplete={f.type === "secret" ? "new-password" : "off"}
                  spellCheck={false}
                  placeholder={f.type === "secret" && f.set ? "Enter a new key to replace it" : undefined}
                  value={values[f.key]}
                  onChange={(e) => setValues((x) => ({ ...x, [f.key]: e.target.value }))}
                  className={`${input} ${f.type === "secret" ? "font-mono" : ""}`}
                />
              )
            }
          </Field>
        ))}
      </div>
      <SubmitFeedback s={s} />
      <button type="submit" disabled={s.pending} className={`${btn.primary} mt-4`}>
        {s.needsCode ? "Confirm" : `Save ${provider.name}`}
      </button>
    </form>
  );
}

/** "Connected" = switched on and every required key present (saved here or in the server environment). */
function ProviderStatus({ provider }: { provider: PaymentProviderView }) {
  const labels = Object.fromEntries(provider.fields.map((f) => [f.key, f.label]));
  const missing = provider.missing.map((k) => labels[k] ?? k);
  const ok = provider.connected;
  const text = provider.kind === "offline" ? (provider.enabled ? "On" : "Off") : ok ? "Connected" : "Not connected";
  const why = ok
    ? provider.kind === "offline"
      ? "Shown at checkout."
      : "Customers can pay with it."
    : !provider.enabled
      ? missing.length
        ? `Switched off. Still needed: ${missing.join(", ")}.`
        : "Switched off: turn it on and save."
      : `Still needed: ${missing.join(", ")}. Hidden at checkout until then.`;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <span className={`rounded-full px-2.5 py-0.5 font-semibold ${ok ? "bg-ok-soft text-ok" : "bg-alert/10 text-alert-ink"}`}>{text}</span>
      <span className="text-ink/65">{why}</span>
    </p>
  );
}

// ------------------------------------------------------ manual payment methods

type ManualDraft = { name: string; instructions: string; countries: string; enabled: boolean };
const emptyDraft: ManualDraft = { name: "", instructions: "", countries: "", enabled: true };

function draftErrors(d: ManualDraft) {
  const err: Record<string, string> = {};
  if (!d.name.trim()) err.name = "Give the method a name.";
  else if (d.name.trim().length > 60) err.name = "60 characters at most.";
  if (!d.instructions.trim()) err.instructions = "Tell customers how to pay.";
  else if (d.instructions.trim().length > 1000) err.instructions = "1000 characters at most.";
  if (d.countries.trim() && !d.countries.split(",").every((c) => /^[A-Za-z]{2}$/.test(c.trim()))) err.countries = "Two-letter codes separated by commas.";
  return err;
}

const toCountries = (v: string) =>
  v
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);

/**
 * Payment methods the owner defines (bank transfer, EasyPaisa, JazzCash, any wallet or local method).
 * Shown at checkout with their instructions; orders stay Unpaid until marked paid, like cash on delivery.
 */
export function ManualMethods({ methods }: { methods: ManualMethodView[] }) {
  return (
    <section aria-labelledby="manual-h" className="rounded-[24px] bg-white p-5 sm:p-6">
      <h2 id="manual-h" className="font-display text-xl font-bold tracking-[-0.02em]">
        Custom payment methods
      </h2>
      <p className="mt-1 text-[15px] text-ink/70">
        Add any other way to pay: EasyPaisa, JazzCash, a bank transfer, or any local method. Give it a name and tell customers how to pay (for example your
        account number). They see the instructions at checkout and on their order page. Their orders stay unpaid until you mark them paid on the order page.
      </p>
      <div className="mt-4 space-y-4">
        {methods.map((m) => (
          <ManualMethodForm key={m.id} method={m} />
        ))}
        <ManualMethodForm key={`new-${methods.length}`} />
      </div>
    </section>
  );
}

function ManualMethodForm({ method }: { method?: ManualMethodView }) {
  const s = useAdminSubmit(submitManualMethod);
  const del = useAdminSubmit(submitDeleteManualMethod);
  const initial: ManualDraft = method
    ? { name: method.name, instructions: method.instructions, countries: method.countries.join(", "), enabled: method.enabled }
    : emptyDraft;
  const [d, setD] = useState<ManualDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(Boolean(method));
  const set = <K extends keyof ManualDraft>(k: K, v: ManualDraft[K]) => setD((x) => ({ ...x, [k]: v }));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = draftErrors(d);
    setErrors(err);
    if (Object.keys(err).length) return s.reset();
    s.run({ id: method?.id, name: d.name.trim(), instructions: d.instructions.trim(), countries: toCountries(d.countries), enabled: d.enabled });
  }

  if (!method && !open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={btn.secondary}>
        + Add a payment method
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-2xl border-2 border-line p-4">
      {method ? (
        <Toggle
          checked={d.enabled}
          onChange={(v) => set("enabled", v)}
          label={<span className="font-semibold">{method.name}</span>}
          hint={d.enabled ? "Shown at checkout" : "Hidden at checkout"}
        />
      ) : (
        <p className="font-semibold">New payment method</p>
      )}
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <Field label="Name shown at checkout" error={errors.name} hint="e.g. EasyPaisa, JazzCash, Bank transfer">
          {(a) => <input {...a} value={d.name} maxLength={60} onChange={(e) => set("name", e.target.value)} className={input} />}
        </Field>
        <Field label="Only for these countries" error={errors.countries} hint="Two-letter codes, e.g. PK. Empty = everywhere you ship.">
          {(a) => <input {...a} value={d.countries} spellCheck={false} onChange={(e) => set("countries", e.target.value)} className={input} />}
        </Field>
        <Field
          label="Instructions for the customer"
          error={errors.instructions}
          hint="Account name and number, and what to put as the reference."
          className="sm:col-span-2"
        >
          {(a) => (
            <textarea
              {...a}
              rows={4}
              value={d.instructions}
              maxLength={1000}
              onChange={(e) => set("instructions", e.target.value)}
              className={`${input} py-3`}
            />
          )}
        </Field>
      </div>
      <SubmitFeedback s={s} />
      <SubmitFeedback s={del} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={s.pending} className={btn.primary}>
          {s.needsCode ? "Confirm" : method ? `Save ${method.name}` : "Add payment method"}
        </button>
        {method ? (
          del.needsCode ? (
            <button type="button" disabled={del.pending} onClick={() => del.run({ id: method.id, name: method.name })} className={btn.danger}>
              Confirm removal
            </button>
          ) : (
            <ConfirmButton
              label="Remove"
              title={`Remove ${method.name}?`}
              body="Customers will no longer see it at checkout. Existing orders keep it and can still be marked paid."
              confirmLabel="Remove"
              onConfirm={() => del.run({ id: method.id, name: method.name })}
              disabled={del.pending}
            />
          )
        ) : (
          <button
            type="button"
            onClick={() => {
              setD(emptyDraft);
              setErrors({});
              setOpen(false);
            }}
            className={btn.secondary}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
