"use server";

/**
 * Admin Server Actions. Each one goes through the same guarded admin router as
 * /api/admin/* (admin-password session + ADMIN_EMAIL + role, plus 2FA if the
 * owner turned it on, fresh for sensitive ones), writes the audit log, emails the customer where relevant and
 * refreshes the cached catalogue.
 *
 * `code` (optional, last argument): a 6-digit authenticator code or a backup code.
 * Pass it when a previous call answered { ok: false, code: "2fa_fresh_required" }
 * (or "2fa_required"): the action runs the 2FA check first, then the change.
 *
 * Every action returns { ok: true, data } | { ok: false, status, code, message, details }.
 */
import { adminCall, type AdminResult } from "./call";
import type { SiteConfig } from "@/config/site";

async function withCode<T>(code: string | undefined, run: () => Promise<AdminResult<T>>): Promise<AdminResult<T>> {
  if (code) {
    const trimmed = code.trim();
    const body = /^\d{6}$/.test(trimmed.replace(/\s/g, "")) ? { code: trimmed.replace(/\s/g, "") } : { backupCode: trimmed };
    const v = await adminCall("POST", "2fa/verify", { body });
    if (!v.ok) return v;
  }
  return run();
}

async function orderId(number: string): Promise<AdminResult<string>> {
  const r = await adminCall<{ order: { id: string } }>("GET", `orders/by-number/${encodeURIComponent(number)}`);
  return r.ok ? { ok: true, data: r.data.order.id } : r;
}

// ------------------------------ Password -------------------------------------

/** Changes the admin password (needs the current one). Signs out the admin's other browsers. */
export async function adminChangePassword(current: string, next: string, code?: string) {
  return withCode(code, () => adminCall<{ ok: true }>("POST", "password", { body: { current, next } }));
}

// ------------------------------ 2FA ------------------------------------------

/** Starts setup: returns { secret, uri } to show as a QR code (otpauth://...). */
export async function adminStartTotpSetup() {
  return adminCall<{ secret: string; uri: string }>("POST", "2fa/setup");
}
/** Confirms setup with the first code; returns one-time backup codes to show once. */
export async function adminEnableTotp(code: string) {
  return adminCall<{ backupCodes: string[] }>("POST", "2fa/enable", { body: { code } });
}
/** The 2FA check for this session (6-digit code or a backup code). */
export async function adminVerifyTotp(code: string) {
  const c = code.trim().replace(/\s/g, "");
  return adminCall<{ verifiedAt: string }>("POST", "2fa/verify", { body: /^\d{6}$/.test(c) ? { code: c } : { backupCode: code.trim() } });
}
/** Turns 2FA off after a code + explicit confirmation; returns a warning to show. */
export async function adminDisableTotp(code: string) {
  // The endpoint checks the code itself (a fresh code is the 2FA check), so it's not sent twice.
  return adminCall<{ warning: string }>("POST", "2fa/disable", { body: { code: code.replace(/\s/g, ""), confirm: true } });
}

// ------------------------------ Orders -----------------------------------------

export async function adminChangeStatus(
  input: { orderNumber: string; to: "confirmed" | "packed" | "shipped" | "delivered" | "cancelled"; note?: string; courier?: string; trackingNumber?: string },
  code?: string,
) {
  return withCode(code, async () => {
    const id = await orderId(input.orderNumber);
    if (!id.ok) return id;
    return adminCall("POST", `orders/${id.data}/status`, {
      body: { status: input.to, note: input.note || undefined, courier: input.courier || undefined, trackingNumber: input.trackingNumber || undefined },
    });
  });
}

export async function adminSetTracking(input: { orderNumber: string; courier: string; trackingNumber: string }, code?: string) {
  return withCode(code, async () => {
    const id = await orderId(input.orderNumber);
    if (!id.ok) return id;
    return adminCall("POST", `orders/${id.data}/tracking`, { body: { courier: input.courier || null, trackingNumber: input.trackingNumber || null } });
  });
}

/** Cash on delivery: mark paid once the courier hands over the cash. Sensitive. */
export async function adminMarkPaid(input: { orderNumber: string }, code?: string) {
  return withCode(code, async () => {
    const id = await orderId(input.orderNumber);
    if (!id.ok) return id;
    return adminCall("POST", `orders/${id.data}/mark-paid`);
  });
}

/** Full (omit amount) or partial refund in base-currency minor units. Sensitive. */
export async function adminRefund(input: { orderNumber: string; amount?: number; reason?: string; restock?: boolean }, code?: string) {
  return withCode(code, async () => {
    const id = await orderId(input.orderNumber);
    if (!id.ok) return id;
    return adminCall("POST", `orders/${id.data}/refund`, {
      body: { amount: input.amount, reason: input.reason || undefined, restock: Boolean(input.restock) },
    });
  });
}

// ------------------------------ Products -----------------------------------------

export type AdminProductForm = {
  /** Omit (or "") to create. */
  id?: string;
  name: string;
  slug: string;
  brand?: string;
  /** category id */
  category?: string | null;
  summary?: string;
  description?: string;
  details?: string[];
  tags?: string[];
  keywords?: string[];
  optionName?: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  /** comma-separated */
  seoKeywords?: string | null;
  status: "draft" | "active" | "archived";
  /** shown in the home "Featured" section */
  featured?: boolean;
  attributes?: Record<string, string[]>;
  /** Card art; send it to change art.photo / art.photoAlt for products without image rows. Omit to keep. */
  art?: { kind: string; color: string; accent: string; panel: string; photo?: string; photoAlt?: string; photo2?: string } | null;
  images?: { url: string; alt: string; publicId?: string | null; width?: number | null; height?: number | null }[];
  variants: {
    id?: string;
    label: string;
    sku: string;
    price: number;
    compareAt?: number | null;
    stock?: number;
    lowStockThreshold?: number;
    weightGrams?: number;
  }[];
};

export async function adminSaveProduct(input: AdminProductForm, code?: string) {
  const { id, category, ...rest } = input;
  const body = {
    ...rest,
    ...(category !== undefined ? { categoryId: category || null } : {}),
    seoTitle: input.seoTitle || null,
    ...(input.seoKeywords !== undefined ? { seoKeywords: input.seoKeywords || null } : {}),
    seoDescription: input.seoDescription || null,
    variants: input.variants.map((v) => ({ ...v, id: v.id || undefined, compareAt: v.compareAt ?? null })),
  };
  return withCode(code, () => (id ? adminCall("PATCH", `products/${encodeURIComponent(id)}`, { body }) : adminCall("POST", "products", { body })));
}

/** draft / active / archived. Sensitive. */
export async function adminSetProductStatus(input: { id: string; status: "draft" | "active" | "archived" }, code?: string) {
  return withCode(code, () => adminCall("POST", `products/${encodeURIComponent(input.id)}/status`, { body: { status: input.status } }));
}

/** Bulk edit price, "was" price, stock and low-stock level. Sensitive. */
export async function adminBulkUpdateVariants(
  changes: { variantId: string; price?: number; compareAt?: number | null; stock?: number; lowStockThreshold?: number }[],
  code?: string,
) {
  return withCode(code, () => adminCall<{ updated: number }>("POST", "products/bulk", { body: { changes } }));
}

/** CSV import (same columns as the export). dryRun=true validates only. Sensitive. */
export async function adminImportProductsCsv(csv: string, dryRun: boolean, code?: string) {
  return withCode(code, () =>
    adminCall<{ products: number; created: number; updated: number; errors: { row: number; message: string }[]; dryRun: boolean }>("POST", "products/import", {
      body: { csv, dryRun },
    }),
  );
}

export async function adminAdjustStock(
  input: { variantId: string; delta?: number; set?: number; reason?: "restock" | "adjustment" | "return"; note?: string },
  code?: string,
) {
  const { variantId, ...body } = input;
  return withCode(code, () => adminCall("POST", `inventory/${encodeURIComponent(variantId)}/adjust`, { body }));
}

// ------------------------------ Customers, settings, payments ------------------------

/** Blocks/unblocks a customer (signs them out everywhere). Sensitive. */
export async function adminSetCustomerBlocked(input: { userId: string; blocked: boolean; reason?: string }, code?: string) {
  return withCode(code, () =>
    adminCall("POST", `customers/${encodeURIComponent(input.userId)}/block`, { body: { blocked: input.blocked, reason: input.reason } }),
  );
}

/** Settings keys: store, currency, tax, inventory, orders, security, reviews, maintenance, emailTemplates. Sensitive. */
export async function adminUpdateSettings(key: string, patch: Record<string, unknown>, code?: string) {
  return withCode(code, () => adminCall("PATCH", `settings/${encodeURIComponent(key)}`, { body: patch }));
}

/** Turn a payment method on/off and save its keys (secrets: send only when changing). Sensitive. */
export async function adminSavePaymentProvider(id: string, input: { enabled?: boolean; values?: Record<string, unknown> }, code?: string) {
  return withCode(code, () => adminCall("PUT", `payments/${encodeURIComponent(id)}`, { body: input }));
}

// ------------------------------ Categories and departments ------------------------------
// Category tiles and department tiles take their photo, label and order from here (not from the site settings).

export type CategoryForm = {
  /** url slug, e.g. "tshirts" (new id creates, existing id updates) */
  id: string;
  label: string;
  blurb?: string;
  /** https:// or /uploads/<file> from POST /api/admin/uploads */
  photo?: string | null;
  parentId?: string | null;
  sort?: number;
  seoTitle?: string | null;
  seoDescription?: string | null;
  /** comma-separated */
  seoKeywords?: string | null;
};

export async function adminSaveCategory(input: CategoryForm) {
  return adminCall("POST", "categories", { body: input });
}
/** Refused (409 in_use) while products still use the category. */
export async function adminDeleteCategory(id: string) {
  return adminCall("DELETE", `categories/${encodeURIComponent(id)}`);
}
export async function adminReorderCategories(ids: string[]) {
  return adminCall("POST", "categories/reorder", { body: { ids } });
}

/** Renames a generic attribute, e.g. key "audience" -> label "Department". */
export async function adminRenameAttribute(key: string, input: { label: string; sort?: number; filterable?: boolean }) {
  return adminCall("PATCH", `attributes/${encodeURIComponent(key)}`, { body: input });
}
/** Creates or updates one value (e.g. department "men"): label, photo, order. */
export async function adminSaveAttributeValue(
  key: string,
  input: { slug: string; label: string; single?: string | null; photo?: string | null; sort?: number },
) {
  return adminCall("POST", `attributes/${encodeURIComponent(key)}/values`, { body: input });
}
export async function adminDeleteAttributeValue(key: string, slug: string) {
  return adminCall("DELETE", `attributes/${encodeURIComponent(key)}/values/${encodeURIComponent(slug)}`);
}
export async function adminReorderAttributeValues(key: string, slugs: string[]) {
  return adminCall("POST", `attributes/${encodeURIComponent(key)}/values/reorder`, { body: { slugs } });
}

// ------------------------------ Database ------------------------------

/** Live write/read/delete round trip against the store database. */
export async function adminTestDatabase() {
  return adminCall<{ ok: true; roundTripMs: number; checkedAt: string } | { ok: false; error: string; checkedAt: string }>("POST", "database/test");
}

// ------------------------------ Pages ------------------------------

export type PageForm = {
  /** lowercase-with-dashes, e.g. "about-us" (the page lives at /about-us) */
  slug: string;
  title: string;
  /** plain text; a blank line starts a new paragraph */
  body: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  published: boolean;
  showInFooter: boolean;
  sort?: number;
};

/** Creates (no id) or updates a page. Validation errors: code "invalid_input" with details[{ path, message }]; "slug_taken" (409). */
export async function adminSavePage(input: PageForm & { id?: string }) {
  const { id, ...body } = input;
  return id ? adminCall("PUT", `pages/${encodeURIComponent(id)}`, { body }) : adminCall("POST", "pages", { body });
}
export async function adminDeletePage(id: string) {
  return adminCall("DELETE", `pages/${encodeURIComponent(id)}`);
}
export async function adminReorderPages(ids: string[]) {
  return adminCall("POST", "pages/reorder", { body: { ids } });
}

// ------------------------------ Site (Appearance) ------------------------------

/**
 * Saves the whole site config (full replace; missing parts fall back to the defaults).
 * Validation errors come back as { ok:false, code:"invalid_input", details:[{ path, message }] }.
 * Not 2FA-sensitive; audit-logged; the storefront picks it up immediately.
 */
export async function adminSaveSite(site: SiteConfig) {
  return adminCall<SiteConfig>("PUT", "site", { body: site });
}

/** Puts one part of the site config back to the defaults. */
export async function adminResetSitePart(part: "intro" | "brand" | "theme" | "announcement" | "hero" | "homepage" | "navigation" | "footer" | "seo" | "copy") {
  return adminCall<SiteConfig>("POST", "site/reset", { body: { part } });
}

/**
 * Any other admin endpoint (coupons, reviews, shipping, tax, categories, attributes...),
 * same paths as /api/admin/* in docs/BACKEND.md. Example:
 *   adminRequest("POST", "coupons", { code: "SPRING", type: "percent", value: 15 })
 */
export async function adminRequest(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, code?: string) {
  return withCode(code, () => adminCall(method, path, { body }));
}
