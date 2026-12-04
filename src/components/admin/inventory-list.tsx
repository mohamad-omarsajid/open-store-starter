"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Field, SubmitFeedback, useAdminMode, useAdminSubmit } from "./form-kit";
import { fetchStockHistory, submitStockAdjust, submitThreshold, type StockMove } from "./submit";
import { btn, input } from "./ui";
import { fmt } from "./format";

export type InventoryItem = {
  variantId: string;
  sku: string;
  label: string;
  productId: string;
  productName: string;
  productStatus: string;
  stock: number;
  lowStockThreshold: number;
};

const reasonLabels: Record<string, string> = {
  seed: "Opening stock",
  order: "Sold",
  order_cancelled: "Order cancelled",
  restock: "Restock",
  adjustment: "Adjustment",
  import: "CSV import",
  return: "Return",
};

function StockBadge({ stock, low }: { stock: number; low: number }) {
  if (stock === 0) return <span className="rounded-full bg-alert-ink px-2 py-0.5 text-xs font-bold text-white">Sold out</span>;
  if (stock <= low) return <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-bold">Low</span>;
  return null;
}

export function InventoryList({ rows }: { rows: InventoryItem[] }) {
  const [open, setOpen] = useState<{ id: string; panel: "adjust" | "history" } | null>(null);
  if (!rows.length)
    return (
      <div className="rounded-[24px] bg-white px-6 py-10 text-center">
        <p className="font-display text-xl font-bold">Nothing matches</p>
        <p className="mt-1 text-ink/70">No variants match this search or filter.</p>
      </div>
    );
  return (
    <div className="overflow-hidden rounded-[24px] bg-white">
      <div
        className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_6rem_6rem_minmax(0,14rem)] gap-3 border-b border-line px-5 py-3 text-sm font-semibold text-ink/60 md:grid"
        aria-hidden
      >
        <span>Product · variant</span>
        <span>SKU</span>
        <span className="text-right">In stock</span>
        <span className="text-right">Low at</span>
        <span className="text-right">Actions</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const isOpen = open?.id === r.variantId;
          const toggle = (panel: "adjust" | "history") => setOpen(isOpen && open?.panel === panel ? null : { id: r.variantId, panel });
          return (
            <li key={r.variantId} className={r.stock <= r.lowStockThreshold ? "bg-accent-soft/25" : ""}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_6rem_6rem_minmax(0,14rem)] md:px-5">
                <div className="min-w-0">
                  <Link href={`/admin/products/${r.productId}`} className="rounded font-semibold hover:underline">
                    {r.productName}
                  </Link>
                  <span className="block text-sm text-ink/65">
                    {r.label}
                    {r.productStatus !== "active" ? ` · ${r.productStatus}` : ""}
                    <span className="md:hidden"> · {r.sku}</span>
                  </span>
                </div>
                <span className="hidden font-mono text-sm text-ink/70 md:block">{r.sku}</span>
                <span className="flex items-center justify-end gap-2 text-right">
                  <StockBadge stock={r.stock} low={r.lowStockThreshold} />
                  <span className="font-display text-xl font-bold tabular-nums">{r.stock}</span>
                </span>
                <span className="col-span-2 text-sm text-ink/65 md:col-span-1 md:text-right md:text-[15px] md:text-ink">
                  <span className="md:hidden">Low-stock level: </span>
                  {r.lowStockThreshold}
                </span>
                <span className="col-span-2 flex flex-wrap gap-2 md:col-span-1 md:justify-end">
                  <button type="button" aria-expanded={isOpen && open?.panel === "adjust"} onClick={() => toggle("adjust")} className={btn.small}>
                    Adjust
                  </button>
                  <button type="button" aria-expanded={isOpen && open?.panel === "history"} onClick={() => toggle("history")} className={btn.small}>
                    History
                  </button>
                </span>
              </div>
              {isOpen ? (
                <div className="animate-fade border-t border-line bg-surface/60 px-4 py-4 md:px-5">
                  {open.panel === "adjust" ? <AdjustPanel r={r} /> : <HistoryPanel variantId={r.variantId} />}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AdjustPanel({ r }: { r: InventoryItem }) {
  const s = useAdminSubmit(submitStockAdjust);
  const t = useAdminSubmit(submitThreshold);
  const [how, setHow] = useState<"delta" | "set">("delta");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState<"restock" | "adjustment" | "return">("restock");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [low, setLow] = useState(String(r.lowStockThreshold));
  const [lowErr, setLowErr] = useState<string | null>(null);

  const n = Number(value);
  const valid = value.trim() !== "" && Number.isInteger(n) && (how === "set" ? n >= 0 : n !== 0);
  const after = valid ? (how === "set" ? n : r.stock + n) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return setErr(how === "set" ? "Enter the new stock level (0 or more)." : "Enter how many to add, or a negative number to remove.");
          if (after !== null && after < 0) return setErr(`There are only ${r.stock} in stock.`);
          if (reason === "adjustment" && !note.trim()) return setErr("Say why for an adjustment (e.g. damaged, recount). It goes in the history.");
          setErr(null);
          s.run({ variantId: r.variantId, how, value: n, reason, note: note.trim() });
        }}
      >
        <fieldset>
          <legend className="font-semibold">Change stock for {r.label}</legend>
          <div className="mt-2 flex flex-wrap gap-4 text-[15px]">
            <label className="flex items-center gap-2">
              <input type="radio" name={`how-${r.variantId}`} checked={how === "delta"} onChange={() => setHow("delta")} className="h-5 w-5 accent-brand" />
              Add or remove
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name={`how-${r.variantId}`} checked={how === "set"} onChange={() => setHow("set")} className="h-5 w-5 accent-brand" />
              Set to a count
            </label>
          </div>
        </fieldset>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label={how === "set" ? "New stock level" : "Units (+ or −)"} error={err}>
            {(a) => (
              <input
                {...a}
                inputMode="numeric"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={how === "set" ? "40" : "+12 or -2"}
                className={input}
              />
            )}
          </Field>
          <Field label="Reason">
            {(a) => (
              <select {...a} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} className={input}>
                <option value="restock">Restock (delivery in)</option>
                <option value="return">Return to stock</option>
                <option value="adjustment">Adjustment (damage, recount)</option>
              </select>
            )}
          </Field>
          <Field label="Note (optional)">
            {(a) => <input {...a} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={input} />}
          </Field>
        </div>
        <p className="mt-2 text-sm text-ink/70" aria-live="polite">
          {after !== null ? `Stock goes from ${r.stock} to ${after}.` : `Now ${r.stock} in stock.`}
        </p>
        <SubmitFeedback s={s} />
        <button type="submit" disabled={s.pending} className={`${btn.primary} mt-3`}>
          {s.pending ? "Saving…" : "Save stock change"}
        </button>
      </form>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!/^\d+$/.test(low.trim())) return setLowErr("A whole number, 0 or more.");
          setLowErr(null);
          t.run({ variantId: r.variantId, lowStockThreshold: Number(low) });
        }}
      >
        <Field label="Low-stock level" hint="Shown as low (and on the dashboard) at or below this." error={lowErr}>
          {(a) => <input {...a} inputMode="numeric" value={low} onChange={(e) => setLow(e.target.value)} className={`${input} max-w-[8rem]`} />}
        </Field>
        <SubmitFeedback s={t} />
        <button type="submit" disabled={t.pending} className={`${btn.secondary} mt-3`}>
          Save level
        </button>
      </form>
    </div>
  );
}

function HistoryPanel({ variantId }: { variantId: string }) {
  const mode = useAdminMode();
  const [state, setState] = useState<{ rows: StockMove[] | null; error: string | null }>({ rows: null, error: null });

  // Load when the panel opens.
  useEffect(() => {
    let alive = true;
    fetchStockHistory(variantId, mode).then((r) => {
      if (alive) setState(r.ok ? { rows: r.rows, error: null } : { rows: null, error: r.message });
    });
    return () => {
      alive = false;
    };
  }, [variantId, mode]);
  if (state.error) return <p className="font-semibold text-alert-ink">{state.error}</p>;
  if (!state.rows) return <p className="text-ink/65">Loading history…</p>;
  if (!state.rows.length) return <p className="text-ink/65">No stock changes recorded yet.</p>;
  return (
    <div>
      <p className="mb-2 font-semibold">Stock history (newest first)</p>
      <ol className="max-h-80 space-y-0 overflow-y-auto rounded-2xl bg-white">
        {state.rows.map((m) => (
          <li key={m.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-3 border-b border-line px-3 py-2 text-[15px] last:border-0">
            <span className={`font-bold tabular-nums ${m.delta > 0 ? "text-ok" : m.delta < 0 ? "text-alert-ink" : ""}`}>
              {m.delta > 0 ? `+${m.delta}` : m.delta}
            </span>
            <span className="min-w-0">
              {reasonLabels[m.reason] ?? m.reason}
              {m.orderNumber ? (
                <>
                  {" "}
                  <Link href={`/admin/orders/${m.orderNumber}`} className="rounded font-semibold text-brand underline-offset-4 hover:underline">
                    {m.orderNumber}
                  </Link>
                </>
              ) : null}
              {m.note ? <span className="text-ink/65"> · {m.note}</span> : null}
              <span className="block text-sm text-ink/55">
                {fmt.dateTime(m.at)} · {m.by ?? (m.reason === "order" ? "customer checkout" : "system")}
              </span>
            </span>
            <span className="text-sm tabular-nums text-ink/65">→ {m.stockAfter}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
