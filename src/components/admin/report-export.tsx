"use client";

import { useAdminMode } from "./form-kit";
import { Icon, btn } from "./ui";

function csv(rows: Record<string, string | number>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; // no spreadsheet formulas
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}

/**
 * CSV for one report section. Live: the backend builds it
 * (GET /api/admin/reports/:kind/export). Preview: built here from the sample rows.
 */
export function ExportCsv({ kind, from, to, rows, label }: { kind: string; from: string; to: string; rows: Record<string, string | number>[]; label: string }) {
  const mode = useAdminMode();
  const name = `${kind}-${from.slice(0, 10)}-to-${to.slice(0, 10)}.csv`;
  return (
    <button
      type="button"
      onClick={() => {
        const link = document.createElement("a");
        let url: string | null = null;
        if (mode === "live") {
          link.href = `/api/admin/reports/${encodeURIComponent(kind)}/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
        } else {
          url = URL.createObjectURL(new Blob([`﻿${csv(rows)}`], { type: "text/csv;charset=utf-8" }));
          link.href = url;
        }
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        if (url) setTimeout(() => URL.revokeObjectURL(url!), 1000);
      }}
      className={btn.small}
      aria-label={`Download ${label} as CSV`}
    >
      <Icon name="download" className="h-4 w-4" />
      CSV
    </button>
  );
}
