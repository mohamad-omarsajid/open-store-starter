"use client";

import { useState } from "react";
import { ConfirmButton } from "./confirm";
import { Field, SubmitFeedback, useAdminSubmit } from "./form-kit";
import { submitCashReceived, submitRefund, submitStatusChange, submitTracking } from "./submit";
import { btn, input } from "./ui";
import { fromPounds, money, toPounds } from "./format";

type Props = {
  number: string;
  status: string;
  statusLabel: string;
  /** Allowed next statuses with labels (from nextStatuses in the order service). */
  next: { status: string; label: string }[];
  paymentProvider: string;
  paymentStatus: string;
  total: number;
  refunded: number;
  courier: string | null;
  trackingNumber: string | null;
};

const couriers = ["Royal Mail", "DPD", "Evri", "TCS", "Other"];

export function OrderStatusActions(p: Props) {
  const s = useAdminSubmit(submitStatusChange);
  const [picked, setPicked] = useState<string | null>(null);
  const [courier, setCourier] = useState(p.courier ?? "");
  const [tracking, setTracking] = useState(p.trackingNumber ?? "");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);

  if (!p.next.length) {
    return (
      <p className="text-[15px] text-ink/70">
        {p.status === "delivered"
          ? "Delivered orders are finished. To give money back, use a refund below."
          : `This order is ${p.statusLabel.toLowerCase()}; there is nothing more to change.`}
      </p>
    );
  }

  const target = p.next.find((n) => n.status === picked);
  const shipping = picked === "shipped";
  const cancelling = picked === "cancelled";

  function confirm(e?: React.FormEvent) {
    e?.preventDefault();
    if (!target) return;
    if (shipping && (!courier || !tracking.trim())) {
      setErr("Add the courier and tracking number so the customer can follow the parcel.");
      return;
    }
    setErr(null);
    s.run({
      orderNumber: p.number,
      to: target.status,
      note: note.trim() || undefined,
      courier: shipping ? courier : undefined,
      trackingNumber: shipping ? tracking.trim() : undefined,
    });
  }

  return (
    <div>
      <p className="text-sm text-ink/65">Move this order to:</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {p.next.map((n) => (
          <button
            key={n.status}
            type="button"
            aria-pressed={picked === n.status}
            onClick={() => {
              setPicked(picked === n.status ? null : n.status);
              s.reset();
              setErr(null);
            }}
            className={`${n.status === "cancelled" ? btn.danger : btn.secondary} ${picked === n.status ? "!border-ink !bg-ink !text-white" : ""}`}
          >
            {n.status === "cancelled" ? "Cancel order" : `Mark ${n.label.toLowerCase()}`}
          </button>
        ))}
      </div>

      {target ? (
        <form onSubmit={confirm} className="animate-fade mt-4 space-y-3 rounded-2xl bg-surface p-4" noValidate>
          <p className="font-semibold">{cancelling ? "Cancel this order?" : `Change ${p.statusLabel} → ${target.label}`}</p>
          <p className="text-sm text-ink/70">
            {cancelling
              ? `Stock goes back on sale and any coupon use is freed. ${p.paymentStatus === "paid" ? "The customer has paid: refund them as well." : ""}`
              : "The customer gets an email about the change."}
          </p>
          {shipping ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Courier" error={err && !courier ? err : null}>
                {(a) => (
                  <select {...a} value={courier} onChange={(e) => setCourier(e.target.value)} className={input}>
                    <option value="">Choose…</option>
                    {couriers.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Tracking number" error={err && courier && !tracking.trim() ? err : null}>
                {(a) => <input {...a} value={tracking} onChange={(e) => setTracking(e.target.value)} autoComplete="off" spellCheck={false} className={input} />}
              </Field>
            </div>
          ) : null}
          <Field label={cancelling ? "Reason (shown to the customer)" : "Note (optional)"}>
            {(a) => <input {...a} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={input} />}
          </Field>
          <SubmitFeedback s={s} />
          <div className="flex flex-wrap gap-2">
            {cancelling && !s.needsCode ? (
              <ConfirmButton
                label="Cancel order"
                title={`Cancel ${p.number}?`}
                body={
                  <p>
                    The customer is emailed that the order is cancelled, the stock goes back on sale and any coupon use is freed.
                    {p.paymentStatus === "paid" ? " They have paid, so refund them as well (Payment, below)." : ""} This can&apos;t be undone.
                  </p>
                }
                confirmLabel="Cancel order"
                disabled={s.pending}
                onConfirm={() => confirm()}
              />
            ) : (
              <button type="submit" disabled={s.pending} className={cancelling ? btn.danger : btn.primary}>
                {s.pending ? "Saving…" : cancelling ? "Confirm with code" : `Mark ${target.label.toLowerCase()}`}
              </button>
            )}
            <button type="button" onClick={() => setPicked(null)} className={btn.secondary}>
              Back
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function TrackingForm(p: Pick<Props, "number" | "courier" | "trackingNumber">) {
  const s = useAdminSubmit(submitTracking);
  const [courier, setCourier] = useState(p.courier ?? "");
  const [tracking, setTracking] = useState(p.trackingNumber ?? "");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!courier || !tracking.trim()) return setErr("Both the courier and the tracking number are needed.");
        if (!/^[A-Za-z0-9 -]{6,40}$/.test(tracking.trim())) return setErr("Tracking numbers are 6–40 letters and digits.");
        setErr(null);
        s.run({ orderNumber: p.number, courier, trackingNumber: tracking.trim() });
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Courier">
          {(a) => (
            <select {...a} value={courier} onChange={(e) => setCourier(e.target.value)} className={input}>
              <option value="">Choose…</option>
              {couriers.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Tracking number" error={err}>
          {(a) => <input {...a} value={tracking} onChange={(e) => setTracking(e.target.value)} autoComplete="off" spellCheck={false} className={input} />}
        </Field>
      </div>
      <SubmitFeedback s={s} />
      <button type="submit" disabled={s.pending} className={btn.secondary}>
        {s.pending ? "Saving…" : "Save tracking"}
      </button>
    </form>
  );
}

export function CashReceived({ number, total }: { number: string; total: number }) {
  const s = useAdminSubmit(submitCashReceived);
  return (
    <div>
      <p className="text-[15px] text-ink/75">The courier collects {money(total)} in cash. Mark it received once the money reaches you.</p>
      <SubmitFeedback s={s} />
      <button type="button" disabled={s.pending} onClick={() => s.run({ orderNumber: number })} className={`${btn.secondary} mt-3`}>
        Mark cash received
      </button>
    </div>
  );
}

export function RefundForm({ number, total, refunded }: { number: string; total: number; refunded: number }) {
  const s = useAdminSubmit(submitRefund);
  const left = total - refunded;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(toPounds(left));
  const [reason, setReason] = useState("");
  const [restock, setRestock] = useState(true);
  const [amountErr, setAmountErr] = useState<string | null>(null);
  const [reasonErr, setReasonErr] = useState<string | null>(null);

  if (left <= 0) return <p className="text-[15px] text-ink/70">This order has been refunded in full.</p>;

  function go() {
    const minor = fromPounds(amount);
    const aErr = minor === null || minor <= 0 ? "Enter an amount in pounds, e.g. 12.50." : minor > left ? `You can refund at most ${money(left)}.` : null;
    const rErr = reason.trim() ? null : "Add a reason; it goes on the customer's email and the audit log.";
    setAmountErr(aErr);
    setReasonErr(rErr);
    if (aErr || rErr || minor === null) return;
    s.run({ orderNumber: number, amount: minor, reason: reason.trim(), restock });
  }
  if (!open)
    return (
      <div>
        <p className="text-[15px] text-ink/75">
          Up to {money(left)} can be refunded{refunded ? ` (${money(refunded)} already refunded)` : ""}. The money goes back the way the customer paid.
        </p>
        <button type="button" onClick={() => setOpen(true)} className={`${btn.danger} mt-3`}>
          Refund…
        </button>
      </div>
    );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
      className="animate-fade space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <Field label="Amount (£)" hint={`Max ${money(left)}`} error={amountErr}>
          {(a) => <input {...a} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={input} />}
        </Field>
        <Field label="Reason" error={reasonErr}>
          {(a) => (
            <input {...a} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Arrived damaged" className={input} />
          )}
        </Field>
      </div>
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="h-5 w-5 accent-brand" />
        Put the items back in stock
      </label>
      <SubmitFeedback s={s} />
      <div className="flex flex-wrap gap-2">
        {s.needsCode ? (
          <button type="submit" disabled={s.pending} className={btn.danger}>
            {s.pending ? "Refunding…" : "Confirm refund"}
          </button>
        ) : (
          <ConfirmButton
            label={s.pending ? "Refunding…" : `Refund ${fromPounds(amount) !== null ? money(fromPounds(amount)!) : ""}`}
            title={`Refund ${fromPounds(amount) !== null ? money(fromPounds(amount)!) : "this amount"}?`}
            body={
              <p>
                The money goes back the way the customer paid{restock ? ", and the items go back in stock" : ""}. The customer is emailed. A refund can&apos;t
                be undone.
              </p>
            }
            confirmLabel="Refund now"
            disabled={s.pending}
            onConfirm={go}
          />
        )}
        <button type="button" onClick={() => setOpen(false)} className={btn.secondary}>
          Back
        </button>
      </div>
    </form>
  );
}

export function PrintButtons() {
  const print = (doc: "invoice" | "slip") => {
    const root = document.documentElement;
    root.dataset.print = doc;
    const clear = () => {
      delete root.dataset.print;
      window.removeEventListener("afterprint", clear);
    };
    window.addEventListener("afterprint", clear);
    window.print();
  };
  return (
    <>
      <button type="button" onClick={() => print("invoice")} className={btn.small}>
        Print invoice
      </button>
      <button type="button" onClick={() => print("slip")} className={btn.small}>
        Print packing slip
      </button>
    </>
  );
}
