"use server";

import { adminStockHistory } from "@/server/admin/pages";

/**
 * Stock history for one variant, for the Inventory screen (called from the
 * browser when a row's History panel opens). adminStockHistory runs the full
 * admin check through the guarded admin router, so this exposes nothing extra.
 */
export async function loadStockHistoryAction(variantId: string) {
  if (typeof variantId !== "string" || !variantId || variantId.length > 64) return { ok: false as const, message: "Unknown variant" };
  const r = await adminStockHistory(variantId);
  if (!r.ok) return { ok: false as const, message: r.message };
  return {
    ok: true as const,
    rows: r.data.map((m) => ({
      id: m.id,
      delta: m.delta,
      stockAfter: m.stockAfter,
      reason: m.reason as string,
      note: m.note,
      orderNumber: m.orderNumber,
      by: m.by,
      at: m.at instanceof Date ? m.at.toISOString() : String(m.at),
    })),
  };
}
