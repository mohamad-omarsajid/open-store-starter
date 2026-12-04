"use client";

import Image from "next/image";
import Link from "next/link";
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { Field, SubmitFeedback, useAdminMode, useAdminSubmit } from "./form-kit";
import { submitBulkEdit, submitCsvImport, type BulkChange } from "./submit";
import { Icon, btn, input } from "./ui";
import { fromPounds, money, toPounds } from "./format";

export type ProductRow = {
  id: string;
  name: string;
  brand: string;
  category: string;
  photo: string | null;
  photoAlt: string;
  optionName: string;
  status: string;
  featured: boolean;
  variants: { id: string; label: string; sku: string; price: number; stock: number; lowStockThreshold: number }[];
};

type Props = { rows: ProductRow[]; initialQuery: string; initialLowOnly: boolean };

export function ProductsTable({ rows, initialQuery, initialLowOnly }: Props) {
  const mode = useAdminMode();
  const [q, setQ] = useState(initialQuery);
  const [lowOnly, setLowOnly] = useState(initialLowOnly);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const searchId = useId();
  // The box updates as you type; the (bigger) list filters a moment behind, so typing never stutters.
  const dq = useDeferredValue(q);

  const visible = useMemo(() => {
    const t = dq.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!lowOnly || r.variants.some((v) => v.stock <= v.lowStockThreshold)) &&
        (!featuredOnly || r.featured) &&
        (!t || [r.name, r.brand, r.category, ...r.variants.map((v) => v.sku)].some((s) => s.toLowerCase().includes(t))),
    );
  }, [rows, dq, lowOnly, featuredOnly]);

  const allOn = visible.length > 0 && visible.every((r) => selected.has(r.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleAll = () => setSelected(allOn ? new Set() : new Set(visible.map((r) => r.id)));
  const chosen = useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-64">
          <label htmlFor={searchId} className="sr-only">
            Search products
          </label>
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink/45" />
          <input id={searchId} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, brand or SKU" className={`${input} pl-11`} />
        </div>
        <button
          type="button"
          aria-pressed={lowOnly}
          onClick={() => setLowOnly(!lowOnly)}
          className={`${btn.secondary} ${lowOnly ? "!border-ink !bg-ink !text-white" : ""}`}
        >
          Low stock only
        </button>
        <button
          type="button"
          aria-pressed={featuredOnly}
          onClick={() => setFeaturedOnly(!featuredOnly)}
          className={`${btn.secondary} ${featuredOnly ? "!border-ink !bg-ink !text-white" : ""}`}
        >
          Featured only
        </button>
        <button type="button" onClick={() => (mode === "live" ? downloadUrl("/api/admin/products/export") : downloadCsv(rows))} className={btn.secondary}>
          <Icon name="download" className="h-5 w-5" />
          Export CSV
        </button>
        <CsvImport rows={rows} />
      </div>

      <p className="mt-4 text-sm text-ink/65" aria-live="polite">
        Showing {visible.length} of {rows.length}
        {selected.size ? ` · ${selected.size} selected` : ""}
      </p>

      {visible.length ? (
        <>
          <div className="mt-2 hidden overflow-hidden rounded-[24px] bg-white md:block">
            <table className="w-full text-left text-[15px]">
              <thead className="border-b border-line text-sm text-ink/60">
                <tr>
                  <th scope="col" className="w-12 py-3 pl-5">
                    <input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="Select all shown products" className="h-5 w-5 accent-brand" />
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Product
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Variants
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Price
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Featured
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">
                    Stock
                  </th>
                  <th scope="col" className="py-3 pl-2 pr-5">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className={`border-b border-line last:border-0 ${selected.has(r.id) ? "bg-brand-soft/40" : "hover:bg-surface/60"}`}>
                    <td className="py-3 pl-5">
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => toggle(r.id)}
                        aria-label={`Select ${r.name}`}
                        className="h-5 w-5 accent-brand"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <Thumb r={r} />
                        <div className="min-w-0">
                          <Link href={`/admin/products/${r.id}`} className="rounded font-semibold text-ink underline-offset-4 hover:underline">
                            {r.name}
                          </Link>
                          <span className="block text-sm text-ink/55">
                            {r.brand} · {r.category}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-ink/75">{r.variants.length === 1 ? "1 variant" : `${r.variants.length} ${r.optionName.toLowerCase()}s`}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">{priceRange(r)}</td>
                    <td className="px-3 py-3">{r.featured ? <FeaturedBadge /> : <span className="sr-only">No</span>}</td>
                    <td className="px-3 py-3 text-right">
                      <StockCell r={r} />
                    </td>
                    <td className="py-3 pl-2 pr-5 text-right">
                      <EditLink id={r.id} name={r.name} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-2 md:hidden">
            <label className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold">
              <input type="checkbox" checked={allOn} onChange={toggleAll} className="h-5 w-5 accent-brand" />
              Select all shown
            </label>
            <ul className="space-y-3">
              {visible.map((r) => (
                <li key={r.id} className={`flex gap-3 rounded-[20px] p-3.5 ${selected.has(r.id) ? "bg-brand-soft/60" : "bg-white"}`}>
                  <input
                    type="checkbox"
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    aria-label={`Select ${r.name}`}
                    className="mt-1 h-5 w-5 shrink-0 accent-brand"
                  />
                  <Thumb r={r} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/products/${r.id}`} className="block rounded font-semibold leading-snug">
                      {r.name}
                    </Link>
                    <span className="block text-sm text-ink/60">
                      {priceRange(r)} · {r.variants.length === 1 ? "1 variant" : `${r.variants.length} variants`}
                    </span>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <StockCell r={r} align="left" />
                      {r.featured ? <FeaturedBadge /> : null}
                    </div>
                  </div>
                  <EditLink id={r.id} name={r.name} className="self-start" />
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <div className="mt-2 rounded-[24px] bg-white px-6 py-10 text-center">
          <p className="font-display text-xl font-bold">No products match</p>
          <p className="mt-1 text-ink/70">
            {featuredOnly
              ? "No featured products match. Open a product and switch on Featured in its Status box."
              : lowOnly
                ? "Nothing is low on stock with this search."
                : "Try a different name, brand or SKU."}
          </p>
        </div>
      )}

      {chosen.length ? <BulkPanel products={chosen} onClear={() => setSelected(new Set())} /> : null}
    </div>
  );
}

function FeaturedBadge() {
  return <span className="inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-ink">Featured</span>;
}

function Thumb({ r }: { r: ProductRow }) {
  return (
    <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-surface">
      {r.photo ? <Image src={r.photo} alt="" fill sizes="48px" className="object-cover" /> : null}
    </span>
  );
}

function priceRange(r: ProductRow) {
  const prices = r.variants.map((v) => v.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  return lo === hi ? money(lo) : `${money(lo)} – ${money(hi)}`;
}

function StockCell({ r, align = "right" }: { r: ProductRow; align?: "left" | "right" }) {
  const total = r.variants.reduce((s, v) => s + v.stock, 0);
  const out = r.variants.filter((v) => v.stock === 0);
  const lowV = r.variants.filter((v) => v.stock > 0 && v.stock <= v.lowStockThreshold);
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${align === "right" ? "justify-end" : ""}`}>
      <span className="font-semibold tabular-nums">{total}</span>
      {out.length ? (
        <span className="rounded-full bg-alert-ink px-2 py-0.5 text-xs font-bold text-white" title={out.map((v) => v.label).join(", ")}>
          {out.length === r.variants.length ? "Sold out" : `${out.length} sold out`}
        </span>
      ) : null}
      {lowV.length ? (
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-bold text-ink" title={lowV.map((v) => `${v.label}: ${v.stock}`).join(", ")}>
          Low: {lowV.map((v) => `${v.label} ${v.stock}`).join(", ")}
        </span>
      ) : null}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Bulk edit
// ---------------------------------------------------------------------------

type PriceMode = "none" | "set" | "up" | "down";
type StockMode = "none" | "set" | "add";

function BulkPanel({ products, onClear }: { products: ProductRow[]; onClear: () => void }) {
  const s = useAdminSubmit(submitBulkEdit);
  const [priceMode, setPriceMode] = useState<PriceMode>("none");
  const [priceVal, setPriceVal] = useState("");
  const [stockMode, setStockMode] = useState<StockMode>("none");
  const [stockVal, setStockVal] = useState("");

  const variants = products.flatMap((p) => p.variants.map((v) => ({ ...v, product: p.name })));

  let priceErr: string | null = null;
  let newPrice: ((p: number) => number) | null = null;
  if (priceMode !== "none") {
    if (priceMode === "set") {
      const m = fromPounds(priceVal);
      if (m === null) priceErr = priceVal ? "Enter a price like 24.99" : null;
      else newPrice = () => m;
    } else {
      const n = Number(priceVal);
      if (!priceVal || !Number.isFinite(n) || n <= 0 || n >= 100) priceErr = priceVal ? "Enter a percentage between 0 and 100" : null;
      else newPrice = (p) => Math.max(0, Math.round((p * (priceMode === "up" ? 100 + n : 100 - n)) / 100));
    }
  }
  let stockErr: string | null = null;
  let newStock: ((s: number) => number) | null = null;
  if (stockMode !== "none") {
    const n = Number(stockVal);
    if (!stockVal || !Number.isInteger(n) || (stockMode === "set" && n < 0)) stockErr = stockVal ? "Enter a whole number" : null;
    else newStock = (s0) => (stockMode === "set" ? n : Math.max(0, s0 + n));
  }

  const changes: (BulkChange & { label: string; oldPrice: number; oldStock: number })[] = variants
    .map((v) => ({
      variantId: v.id,
      sku: v.sku,
      label: `${v.product} · ${v.label}`,
      oldPrice: v.price,
      oldStock: v.stock,
      price: newPrice ? newPrice(v.price) : undefined,
      stock: newStock ? newStock(v.stock) : undefined,
    }))
    .filter((c) => (c.price !== undefined && c.price !== c.oldPrice) || (c.stock !== undefined && c.stock !== c.oldStock));

  return (
    <section
      aria-label="Bulk edit"
      className="animate-fade sticky bottom-3 z-20 mt-6 rounded-[24px] border-2 border-ink bg-white p-5 shadow-[0_12px_40px_-12px_rgba(14,31,26,0.35)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold tracking-[-0.02em]">
          Bulk edit {products.length} {products.length === 1 ? "product" : "products"} ({variants.length} variants)
        </h2>
        <button type="button" onClick={onClear} className={btn.small}>
          Clear selection
        </button>
      </div>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!changes.length || priceErr || stockErr) return;
          s.run({ changes: changes.map(({ variantId, sku, price, stock }) => ({ variantId, sku, price, stock })) });
        }}
        className="mt-4 grid gap-4 md:grid-cols-2"
      >
        <fieldset className="min-w-0">
          <legend className="mb-1 text-sm font-semibold">Price</legend>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="bulk-price-mode">
              Price change
            </label>
            <select
              id="bulk-price-mode"
              value={priceMode}
              onChange={(e) => setPriceMode(e.target.value as PriceMode)}
              className={`${input.replace("w-full", "w-auto")} shrink-0`}
            >
              <option value="none">Leave as is</option>
              <option value="set">Set to £</option>
              <option value="up">Raise by %</option>
              <option value="down">Lower by %</option>
            </select>
            {priceMode !== "none" ? (
              <Field
                label={<span className="sr-only">{priceMode === "set" ? "New price in pounds" : "Percentage"}</span>}
                error={priceErr}
                className="min-w-0 flex-1 [&>label]:mb-0"
              >
                {(a) => (
                  <input
                    {...a}
                    inputMode="decimal"
                    value={priceVal}
                    onChange={(e) => setPriceVal(e.target.value)}
                    placeholder={priceMode === "set" ? "24.99" : "10"}
                    className={input}
                  />
                )}
              </Field>
            ) : null}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-1 text-sm font-semibold">Stock</legend>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="bulk-stock-mode">
              Stock change
            </label>
            <select
              id="bulk-stock-mode"
              value={stockMode}
              onChange={(e) => setStockMode(e.target.value as StockMode)}
              className={`${input.replace("w-full", "w-auto")} shrink-0`}
            >
              <option value="none">Leave as is</option>
              <option value="set">Set to</option>
              <option value="add">Add or remove</option>
            </select>
            {stockMode !== "none" ? (
              <Field
                label={<span className="sr-only">{stockMode === "set" ? "New stock level" : "Units to add (negative to remove)"}</span>}
                error={stockErr}
                className="min-w-0 flex-1 [&>label]:mb-0"
              >
                {(a) => (
                  <input
                    {...a}
                    inputMode="numeric"
                    value={stockVal}
                    onChange={(e) => setStockVal(e.target.value)}
                    placeholder={stockMode === "set" ? "25" : "+10 or -3"}
                    className={input}
                  />
                )}
              </Field>
            ) : null}
          </div>
        </fieldset>

        <div className="md:col-span-2">
          {changes.length ? (
            <details open={changes.length <= 4} className="rounded-2xl bg-surface p-3 text-sm">
              <summary className="cursor-pointer font-semibold">
                {changes.length} {changes.length === 1 ? "variant" : "variants"} will change
              </summary>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                {changes.map((c) => (
                  <li key={c.variantId} className="flex flex-wrap justify-between gap-x-3">
                    <span className="min-w-0 truncate">{c.label}</span>
                    <span className="tabular-nums text-ink/75">
                      {c.price !== undefined && c.price !== c.oldPrice ? `${money(c.oldPrice)} → ${money(c.price)}` : null}
                      {c.price !== undefined && c.price !== c.oldPrice && c.stock !== undefined && c.stock !== c.oldStock ? " · " : null}
                      {c.stock !== undefined && c.stock !== c.oldStock ? `stock ${c.oldStock} → ${c.stock}` : null}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <p className="text-sm text-ink/65">Choose a price or stock change to see what will change.</p>
          )}
          <SubmitFeedback s={s} />
          <button type="submit" disabled={!changes.length || Boolean(priceErr || stockErr) || s.pending} className={`${btn.primary} mt-3`}>
            {s.pending ? "Saving…" : `Apply to ${changes.length} ${changes.length === 1 ? "variant" : "variants"}`}
          </button>
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// CSV export / import (client-side)
// ---------------------------------------------------------------------------

const header = ["product_id", "product", "variant_id", "variant", "sku", "price", "stock"];

function csvCell(v: string | number) {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Live mode: the backend builds the full export (same columns the importer reads). */
/** Opens the product's edit page. */
function EditLink({ id, name, className = "" }: { id: string; name: string; className?: string }) {
  return (
    <Link href={`/admin/products/${id}`} className={`${btn.small} inline-flex shrink-0 items-center gap-1.5 ${className}`} aria-label={`Edit ${name}`}>
      <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden>
        <path d="M13.6 3.4l3 3L7 16H4v-3l9.6-9.6z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      Edit
    </Link>
  );
}

function downloadUrl(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = "";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function downloadCsv(rows: ProductRow[]) {
  const lines = [header.join(",")];
  for (const r of rows) for (const v of r.variants) lines.push([r.id, r.name, v.id, v.label, v.sku, toPounds(v.price), v.stock].map(csvCell).join(","));
  const blob = new Blob([`﻿${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Small RFC 4180 parser: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim())) out.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) out.push(row);
  return out;
}

type LiveFile = { name: string; csv: string };

type ImportRow = {
  line: number;
  variantId?: string;
  sku: string;
  label: string;
  oldPrice?: number;
  oldStock?: number;
  price?: number;
  stock?: number;
  error?: string;
};

function CsvImport({ rows }: { rows: ProductRow[] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ name: string; rows: ImportRow[]; problem?: string } | null>(null);
  const s = useAdminSubmit(submitCsvImport);
  const mode = useAdminMode();
  const [liveFile, setLiveFile] = useState<LiveFile | null>(null);
  const fileId = useId();

  async function onFile(f: File | undefined) {
    if (!f) return;
    s.reset();
    if (f.size > 2_000_000) return setPreview({ name: f.name, rows: [], problem: "That file is over 2 MB. Split it into smaller files." });
    const text = await f.text();
    if (mode === "live") {
      // The backend importer validates the full export format itself.
      setLiveFile({ name: f.name, csv: text });
      s.run({ changes: [], csv: text, dryRun: true });
      return;
    }
    const table = parseCsv(text);
    const head = (table[0] ?? []).map((h) => h.trim().toLowerCase());
    const col = (n: string) => head.indexOf(n);
    if (col("sku") < 0 || (col("price") < 0 && col("stock") < 0)) {
      return setPreview({
        name: f.name,
        rows: [],
        problem: "The first row must name the columns, including sku and price and/or stock. Export a CSV to see the format.",
      });
    }
    const bySku = new Map(rows.flatMap((r) => r.variants.map((v) => [v.sku.toLowerCase(), { ...v, product: r.name }] as const)));
    const out: ImportRow[] = table.slice(1).map((cells, i) => {
      const sku = (cells[col("sku")] ?? "").trim();
      const v = bySku.get(sku.toLowerCase());
      const row: ImportRow = { line: i + 2, sku, label: v ? `${v.product} · ${v.label}` : "" };
      if (!v) return { ...row, error: sku ? "No variant has this SKU" : "SKU is empty" };
      row.variantId = v.id;
      row.oldPrice = v.price;
      row.oldStock = v.stock;
      if (col("price") >= 0 && (cells[col("price")] ?? "").trim()) {
        const p = fromPounds(cells[col("price")]);
        if (p === null) return { ...row, error: `Price “${cells[col("price")]}” isn't a number like 24.99` };
        row.price = p;
      }
      if (col("stock") >= 0 && (cells[col("stock")] ?? "").trim()) {
        const n = Number(cells[col("stock")]);
        if (!Number.isInteger(n) || n < 0) return { ...row, error: `Stock “${cells[col("stock")]}” must be a whole number, 0 or more` };
        row.stock = n;
      }
      return row;
    });
    setPreview({ name: f.name, rows: out });
  }

  const valid =
    preview?.rows.filter((r) => !r.error && ((r.price !== undefined && r.price !== r.oldPrice) || (r.stock !== undefined && r.stock !== r.oldStock))) ?? [];
  const errors = preview?.rows.filter((r) => r.error) ?? [];
  const unchanged = (preview?.rows.length ?? 0) - valid.length - errors.length;

  return (
    <>
      <input
        ref={fileRef}
        id={fileId}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button type="button" onClick={() => fileRef.current?.click()} className={btn.secondary}>
        <Icon name="upload" className="h-5 w-5" />
        Import CSV
      </button>

      {liveFile ? (
        <section aria-label="CSV import" className="animate-fade mt-3 w-full rounded-[24px] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold tracking-[-0.02em]">Import: {liveFile.name}</h2>
            <button type="button" onClick={() => (setLiveFile(null), s.reset())} className={btn.small}>
              Close
            </button>
          </div>
          <p className="mt-2 text-[15px] text-ink/75">
            The file is checked first without saving. Use the same columns as Export CSV; products match by slug and variants by SKU.
          </p>
          <SubmitFeedback s={s} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={s.pending} onClick={() => s.run({ changes: [], csv: liveFile.csv, dryRun: true })} className={btn.secondary}>
              Check again
            </button>
            <button type="button" disabled={s.pending} onClick={() => s.run({ changes: [], csv: liveFile.csv, dryRun: false })} className={btn.primary}>
              {s.needsCode ? "Confirm import" : "Import now"}
            </button>
          </div>
        </section>
      ) : null}
      {preview ? (
        <section aria-label="CSV import preview" className="animate-fade mt-3 w-full rounded-[24px] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold tracking-[-0.02em]">Import preview: {preview.name}</h2>
            <button type="button" onClick={() => setPreview(null)} className={btn.small}>
              Close
            </button>
          </div>
          {preview.problem ? (
            <p role="alert" className="mt-3 rounded-2xl bg-alert/10 px-4 py-3 font-medium text-alert-ink">
              {preview.problem}
            </p>
          ) : (
            <>
              <p className="mt-2 text-[15px] text-ink/75">
                {valid.length} {valid.length === 1 ? "row changes" : "rows change"} a variant, {unchanged} unchanged, {errors.length}{" "}
                {errors.length === 1 ? "row has" : "rows have"} a problem and will be skipped. Nothing changes until you apply.
              </p>
              <div className="mt-3 max-h-72 overflow-auto rounded-2xl border border-line">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="sticky top-0 bg-surface text-ink/65">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Line
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        SKU
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Variant
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Change
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.line} className={`border-t border-line ${r.error ? "bg-alert/5" : ""}`}>
                        <td className="px-3 py-1.5 tabular-nums text-ink/60">{r.line}</td>
                        <td className="px-3 py-1.5 font-mono text-[13px]">{r.sku || "—"}</td>
                        <td className="px-3 py-1.5">{r.label || "—"}</td>
                        <td className="px-3 py-1.5">
                          {r.error ? (
                            <span className="font-semibold text-alert-ink">{r.error}</span>
                          ) : (
                            <span className="tabular-nums">
                              {r.price !== undefined && r.price !== r.oldPrice ? `${money(r.oldPrice!)} → ${money(r.price)} ` : ""}
                              {r.stock !== undefined && r.stock !== r.oldStock ? `stock ${r.oldStock} → ${r.stock}` : ""}
                              {(r.price === undefined || r.price === r.oldPrice) && (r.stock === undefined || r.stock === r.oldStock) ? (
                                <span className="text-ink/50">No change</span>
                              ) : null}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <SubmitFeedback s={s} />
              <button
                type="button"
                disabled={!valid.length || s.pending}
                onClick={() => s.run({ changes: valid.map((r) => ({ variantId: r.variantId!, sku: r.sku, price: r.price, stock: r.stock })), csv: "" })}
                className={`${btn.primary} mt-3`}
              >
                Apply {valid.length} {valid.length === 1 ? "change" : "changes"}
              </button>
            </>
          )}
        </section>
      ) : null}
    </>
  );
}
