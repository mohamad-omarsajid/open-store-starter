/**
 * Every admin form submits through ONE function in this file.
 *
 * Live mode (database connected, admin signed in): each function calls the
 * backend server action from src/server/admin/actions.ts, which runs the full
 * admin check (fresh 2FA for sensitive actions), writes the audit log and
 * emails the customer where relevant.
 * Preview mode (no database): nothing is saved. Sensitive actions still
 * imitate the server's "2fa_fresh_required" answer so the code step is visible.
 *
 * `code` = authenticator (or backup) code, sent after a 2fa_fresh_required answer.
 */
import {
  adminBulkUpdateVariants,
  adminChangeStatus,
  adminImportProductsCsv,
  adminMarkPaid,
  adminRefund,
  adminDisableTotp,
  adminAdjustStock,
  adminRequest,
  adminSaveCategory,
  adminDeleteCategory,
  adminReorderCategories,
  adminRenameAttribute,
  adminSaveAttributeValue,
  adminDeleteAttributeValue,
  adminReorderAttributeValues,
  adminResetSitePart,
  adminSaveSite,
  adminSavePaymentProvider,
  adminSaveProduct,
  adminSetCustomerBlocked,
  adminSetProductStatus,
  adminSetTracking,
  adminUpdateSettings,
} from "@/server/admin/actions";
import { loadStockHistoryAction } from "./history-action";
import type { SiteConfig } from "@/config/site";

export type SaveResult =
  | { ok: true; message: string }
  | {
      ok: false;
      reason: "not_wired" | "2fa_fresh_required" | "bad_code" | "invalid" | "error";
      message?: string;
      details?: { path: string; message: string }[];
    };

type Mode = "preview" | "live";
type ActionResult = { ok: true; data?: unknown } | { ok: false; code: string; message: string; details?: unknown };

/** Preview answer: nothing saves. */
function notWired(sensitive: boolean, code?: string): Promise<SaveResult> {
  if (sensitive && !code) return Promise.resolve({ ok: false, reason: "2fa_fresh_required" });
  return Promise.resolve({ ok: false, reason: "not_wired" });
}

/** Maps a server action answer to what the form shows. */
async function live(run: Promise<ActionResult>, message: string): Promise<SaveResult> {
  const r = await run;
  if (r.ok) return { ok: true, message };
  if (r.code === "2fa_fresh_required" || r.code === "2fa_required") return { ok: false, reason: "2fa_fresh_required" };
  if (r.code === "bad_code") return { ok: false, reason: "bad_code", message: r.message };
  const details = Array.isArray(r.details)
    ? (r.details as { path?: unknown; message?: unknown }[])
        .filter((x) => typeof x?.message === "string")
        .map((x) => ({ path: String(x.path ?? ""), message: String(x.message) }))
    : undefined;
  return { ok: false, reason: ["validation", "bad_request", "invalid_input"].includes(r.code) ? "invalid" : "error", message: r.message, details };
}

// ----------------------------- Orders ------------------------------------

export type StatusChangeInput = { orderNumber: string; to: string; note?: string; courier?: string; trackingNumber?: string };
export function submitStatusChange(input: StatusChangeInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(
    adminChangeStatus({ ...input, to: input.to as "confirmed" }, code),
    input.to === "cancelled" ? "Order cancelled. The customer has been emailed." : "Status changed. The customer has been emailed.",
  );
}

export type TrackingInput = { orderNumber: string; courier: string; trackingNumber: string };
export function submitTracking(input: TrackingInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(adminSetTracking(input, code), "Tracking saved.");
}

export function submitCashReceived(input: { orderNumber: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminMarkPaid(input, code), "Marked as paid.");
}

export type RefundInput = { orderNumber: string; amount: number; reason: string; restock: boolean };
export function submitRefund(input: RefundInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminRefund(input, code), "Refund sent. The customer has been emailed.");
}

// ----------------------------- Products ----------------------------------

export type ProductInput = {
  id: string;
  name: string;
  slug: string;
  brand: string;
  category: string;
  summary: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  featured: boolean;
  optionName: string;
  status: "draft" | "active" | "archived";
  /** Only sent when the product has no image rows but an art photo: carries the edited alt text. */
  art?: { kind: string; color: string; accent: string; panel: string; photo?: string; photoAlt?: string } | null;
  /** Only sent when the product has saved images (replaces the rows; images[0] carries the edited alt text). */
  images?: { url: string; alt: string; publicId: string | null; width: number | null; height: number | null }[];
  variants: {
    id: string;
    label: string;
    sku: string;
    price: number;
    compareAt: number | null;
    stock: number;
    lowStockThreshold: number;
    weightGrams: number;
  }[];
};
export function submitProduct(input: ProductInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(adminSaveProduct({ ...input, variants: input.variants.map((v) => ({ ...v, id: v.id || undefined })) }, code), "Product saved.");
}

export function submitArchiveProduct(input: { id: string; archive: boolean }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(
    adminSetProductStatus({ id: input.id, status: input.archive ? "archived" : "active" }, code),
    input.archive ? "Product archived." : "Product restored.",
  );
}

export type BulkChange = { variantId: string; sku: string; price?: number; stock?: number };
export function submitBulkEdit(input: { changes: BulkChange[] }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(
    adminBulkUpdateVariants(
      input.changes.map(({ variantId, price, stock }) => ({ variantId, price, stock })),
      code,
    ),
    `${input.changes.length} ${input.changes.length === 1 ? "variant" : "variants"} updated.`,
  );
}

/** Preview: changes parsed in the browser. Live: the raw CSV goes to the backend importer. */
export async function submitCsvImport(
  input: { changes: BulkChange[]; csv: string; dryRun?: boolean },
  code: string | undefined,
  mode: Mode,
): Promise<SaveResult> {
  if (mode !== "live") return notWired(true, code);
  const r = await adminImportProductsCsv(input.csv, Boolean(input.dryRun), code);
  if (r.ok) {
    const d = r.data;
    const errs = d.errors.length
      ? ` ${d.errors.length} row(s) had problems: ${d.errors
          .slice(0, 3)
          .map((e) => `row ${e.row}: ${e.message}`)
          .join("; ")}.`
      : "";
    return { ok: true, message: `${d.dryRun ? "Check only, nothing saved: " : ""}${d.updated} updated, ${d.created} created.${errs}` };
  }
  return live(Promise.resolve(r), "");
}

// ----------------------------- Customers ---------------------------------

export function submitBlockCustomer(input: { customerId: string; blocked: boolean }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(
    adminSetCustomerBlocked({ userId: input.customerId, blocked: input.blocked }, code),
    input.blocked ? "Customer blocked and signed out." : "Customer unblocked.",
  );
}

// ----------------------------- Settings ----------------------------------

export type StoreSettingsInput = {
  /** Contact details only: the name, tagline and logo live in Appearance → Brand. */
  store: { supportEmail: string; contactPhone: string; address: string; country: string };
  currency: { base: string; currencies: Record<string, { label: string; locale: string; rate: number }> };
};
export async function submitStoreSettings(input: StoreSettingsInput, code: string | undefined, mode: Mode): Promise<SaveResult> {
  if (mode !== "live") return notWired(true, code);
  // The code (if any) is verified by the first call; the second is then fresh.
  const first = await live(adminUpdateSettings("store", input.store, code), "");
  if (!first.ok) return first;
  return live(adminUpdateSettings("currency", input.currency), "Contact details and currencies saved.");
}

export function submitEmailTemplates(input: { statusSubject: string; footer: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminUpdateSettings("emailTemplates", input, code), "Email templates saved.");
}

export function submitMaintenance(input: { enabled: boolean; message: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(
    adminUpdateSettings("maintenance", input, code),
    input.enabled ? "Maintenance mode is on: the shop is closed." : "Maintenance settings saved. The shop is open.",
  );
}

export function submitPaymentProvider(input: { id: string; enabled: boolean; values: Record<string, unknown> }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  const names: Record<string, string> = { cod: "Cash on delivery", paypal: "PayPal", stripe: "Stripe" };
  return live(adminSavePaymentProvider(input.id, { enabled: input.enabled, values: input.values }, code), `${names[input.id] ?? input.id} settings saved.`);
}

/** Owner-defined offline payment method (bank transfer...). No `id` = add a new one. */
export type ManualMethodInput = { id?: string; name: string; instructions: string; countries: string[]; enabled: boolean };
export function submitManualMethod(input: ManualMethodInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  const { id, ...body } = input;
  const slug = id?.replace(/^manual:/, "");
  return live(
    slug ? adminRequest("PUT", `payments/manual/${encodeURIComponent(slug)}`, body, code) : adminRequest("POST", "payments/manual", body, code),
    slug ? `${input.name} saved.` : `${input.name} added.`,
  );
}

export function submitDeleteManualMethod(input: { id: string; name: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminRequest("DELETE", `payments/manual/${encodeURIComponent(input.id.replace(/^manual:/, ""))}`, undefined, code), `${input.name} removed.`);
}

export async function submitDisableTwoFactor(input: { code: string }, code: string | undefined, mode: Mode): Promise<SaveResult> {
  void code;
  if (mode !== "live") return notWired(false, input.code);
  const r = await adminDisableTotp(input.code);
  if (r.ok) return { ok: true, message: r.data.warning };
  return live(Promise.resolve(r), "");
}

// ----------------------------- Inventory ---------------------------------

export type StockAdjustInput = { variantId: string; how: "delta" | "set"; value: number; reason: "restock" | "adjustment" | "return"; note: string };
export function submitStockAdjust(input: StockAdjustInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(
    adminAdjustStock(
      {
        variantId: input.variantId,
        ...(input.how === "set" ? { set: input.value } : { delta: input.value }),
        reason: input.reason,
        note: input.note || undefined,
      },
      code,
    ),
    "Stock updated and added to the history.",
  );
}

export function submitThreshold(input: { variantId: string; lowStockThreshold: number }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(
    adminRequest("PATCH", `inventory/${encodeURIComponent(input.variantId)}`, { lowStockThreshold: input.lowStockThreshold }, code),
    "Low-stock level saved.",
  );
}

export type StockMove = {
  id: string;
  delta: number;
  stockAfter: number;
  reason: string;
  note: string | null;
  orderNumber: string | null;
  by: string | null;
  at: string;
};
/** Stock history for one variant (loaded when the admin opens it). */
export async function fetchStockHistory(variantId: string, mode: Mode): Promise<{ ok: true; rows: StockMove[] } | { ok: false; message: string }> {
  if (mode !== "live") {
    const { previewStockHistory } = await import("@/data/admin-preview");
    return { ok: true, rows: previewStockHistory(variantId) };
  }
  return loadStockHistoryAction(variantId);
}

// ----------------------------- Coupons -----------------------------------

export type CouponInput = {
  id?: string;
  code: string;
  description: string | null;
  type: "percent" | "fixed" | "free_shipping";
  value: number;
  minSubtotal: number;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  productIds: string[];
  categoryIds: string[];
  active: boolean;
};
export function submitCoupon(input: CouponInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  const { id, ...body } = input;
  return live(
    id ? adminRequest("PUT", `coupons/${encodeURIComponent(id)}`, body, code) : adminRequest("POST", "coupons", body, code),
    id ? "Coupon saved." : "Coupon created.",
  );
}

/** Deletes an unused coupon; a used one is switched off instead, so reports keep its history. */
export async function submitCouponDelete(input: { id: string }, code: string | undefined, mode: Mode): Promise<SaveResult> {
  if (mode !== "live") return notWired(true, code);
  const r = await adminRequest("DELETE", `coupons/${encodeURIComponent(input.id)}`, undefined, code);
  if (r.ok)
    return {
      ok: true,
      message: (r.data as { deactivated?: boolean }).deactivated ? "It has been used, so it was switched off instead of deleted." : "Coupon deleted.",
    };
  return live(Promise.resolve(r), "");
}

// ----------------------------- Reviews -----------------------------------

export function submitReviewStatus(input: { id: string; status: "approved" | "hidden" }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(
    adminRequest("POST", `reviews/${encodeURIComponent(input.id)}/status`, { status: input.status }, code),
    input.status === "approved" ? "Review is live on the store." : "Review hidden from the store.",
  );
}

export function submitReviewReply(input: { id: string; reply: string | null }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(
    adminRequest("POST", `reviews/${encodeURIComponent(input.id)}/reply`, { reply: input.reply }, code),
    input.reply ? "Reply published." : "Reply removed.",
  );
}

// ----------------------------- Shipping ----------------------------------

export type ZoneInput = { id?: string; name: string; countries: string[]; sort: number };
export function submitZone(input: ZoneInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  const { id, ...body } = input;
  return live(
    id ? adminRequest("PUT", `shipping/zones/${encodeURIComponent(id)}`, body, code) : adminRequest("POST", "shipping/zones", body, code),
    "Zone saved.",
  );
}
export function submitZoneDelete(input: { id: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminRequest("DELETE", `shipping/zones/${encodeURIComponent(input.id)}`, undefined, code), "Zone deleted.");
}

export type RateInput = {
  id?: string;
  zoneId: string;
  name: string;
  type: "flat" | "weight";
  price: number;
  perKg: number;
  freeOver: number | null;
  minWeightGrams: number | null;
  maxWeightGrams: number | null;
  etaDays: string | null;
  active: boolean;
  sort: number;
};
export function submitRate(input: RateInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  const { id, zoneId, ...body } = input;
  return live(
    id
      ? adminRequest("PUT", `shipping/rates/${encodeURIComponent(id)}`, body, code)
      : adminRequest("POST", `shipping/zones/${encodeURIComponent(zoneId)}/rates`, body, code),
    "Rate saved.",
  );
}
export function submitRateDelete(input: { id: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminRequest("DELETE", `shipping/rates/${encodeURIComponent(input.id)}`, undefined, code), "Rate deleted.");
}

// ----------------------------- Tax ---------------------------------------

export function submitTaxSettings(input: { enabled: boolean; pricesIncludeTax: boolean; taxShipping: boolean }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminRequest("PATCH", "tax", input, code), "Tax settings saved.");
}
export function submitTaxRate(input: { country: string; region: string | null; name: string; rateBps: number }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminRequest("POST", "tax/rates", input, code), "Tax rate saved.");
}
export function submitTaxRateDelete(input: { id: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(true, code);
  return live(adminRequest("DELETE", `tax/rates/${encodeURIComponent(input.id)}`, undefined, code), "Tax rate deleted.");
}

// ----------------------------- Appearance (site config) ----------------------

/** Saves the whole storefront config (full replace). */
export function submitSite(input: SiteConfig, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(adminSaveSite(input), "Store appearance saved. The shop shows it now.");
}

// ----------------------------- Categories, departments, ranges ---------------

/** "category" = categories; "audience" = departments; "stage" = ranges (both are attributes). */
export type TaxonomyKind = "category" | "audience" | "stage";
export type TaxonomyInput = { kind: TaxonomyKind; id: string; label: string; blurb: string; photo: string | null; sort: number; seoKeywords?: string };

export function submitTaxonomy(input: TaxonomyInput, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  const run =
    input.kind === "category"
      ? adminSaveCategory({
          id: input.id,
          label: input.label,
          blurb: input.blurb,
          photo: input.photo,
          sort: input.sort,
          seoKeywords: input.seoKeywords?.trim() || null,
        })
      : adminSaveAttributeValue(input.kind, { slug: input.id, label: input.label, photo: input.photo, sort: input.sort });
  return live(run, `“${input.label}” saved. The shop shows it now.`);
}

/** Saves a new order (ids or slugs, top to bottom). */
export function submitTaxonomyOrder(input: { kind: TaxonomyKind; ids: string[] }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(input.kind === "category" ? adminReorderCategories(input.ids) : adminReorderAttributeValues(input.kind, input.ids), "New order saved.");
}

export async function submitTaxonomyDelete(
  input: { kind: TaxonomyKind; id: string; label: string },
  code: string | undefined,
  mode: Mode,
): Promise<SaveResult> {
  if (mode !== "live") return notWired(false, code);
  const r = await (input.kind === "category" ? adminDeleteCategory(input.id) : adminDeleteAttributeValue(input.kind, input.id));
  if (!r.ok && r.code === "in_use")
    return { ok: false, reason: "error", message: `“${input.label}” still has products in it. Move them to another category first, then delete it.` };
  return live(Promise.resolve(r), `“${input.label}” deleted.`);
}

/** Renames the attribute itself, e.g. "Department" or "Range". */
export function submitAttributeLabel(input: { key: "audience" | "stage"; label: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  return live(adminRenameAttribute(input.key, { label: input.label }), `Renamed to “${input.label}”.`);
}

export type SitePart = "intro" | "brand" | "theme" | "announcement" | "hero" | "homepage" | "navigation" | "footer" | "seo" | "copy";
/** Live: resets one part on the server straight away and returns the whole saved config. */
export async function resetSitePart(part: SitePart, mode: Mode): Promise<{ ok: true; site: SiteConfig | null } | { ok: false; message: string }> {
  if (mode !== "live") return { ok: true, site: null };
  const r = await adminResetSitePart(part);
  return r.ok ? { ok: true, site: r.data } : { ok: false, message: r.message };
}

// ----------------------------- Pages ----------------------------------------

export type PageInput = {
  id?: string;
  slug: string;
  title: string;
  body: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  published: boolean;
  showInFooter: boolean;
};

export async function submitPage(input: PageInput, code: string | undefined, mode: Mode): Promise<SaveResult> {
  if (mode !== "live") return notWired(false, code);
  // TODO(backend): switch to adminSavePage(input) once it exists.
  const { id, ...body } = input;
  return live(
    id ? adminRequest("PUT", `pages/${encodeURIComponent(id)}`, body, code) : adminRequest("POST", "pages", body, code),
    `Page “${input.title}” saved.`,
  );
}

export function submitPageDelete(input: { id: string; title: string }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  // TODO(backend): switch to adminDeletePage(id) once it exists.
  return live(adminRequest("DELETE", `pages/${encodeURIComponent(input.id)}`, undefined, code), `Page “${input.title}” deleted.`);
}

export function submitPageOrder(input: { ids: string[] }, code: string | undefined, mode: Mode) {
  if (mode !== "live") return notWired(false, code);
  // TODO(backend): switch to adminReorderPages(ids) once it exists.
  return live(adminRequest("POST", "pages/reorder", { ids: input.ids }, code), "New page order saved.");
}

// ----------------------------- Database -------------------------------------

/** Runs a live connection test. Read-only: it never changes data. */
export async function submitDatabaseTest(input: Record<string, never>, code: string | undefined, mode: Mode): Promise<SaveResult> {
  void input;
  if (mode !== "live")
    return { ok: false, reason: "error", message: "No database is configured, so there is nothing to test yet. Follow the steps below first." };
  const r = await adminRequest("POST", "database/test", {}, code);
  if (!r.ok) return live(Promise.resolve(r), "");
  const d = r.data as { ok?: boolean; latencyMs?: number; message?: string };
  if (d?.ok === false) return { ok: false, reason: "error", message: d.message ?? "The database didn't answer." };
  return { ok: true, message: `Connection works${typeof d?.latencyMs === "number" ? ` (answered in ${d.latencyMs} ms)` : ""}.` };
}
