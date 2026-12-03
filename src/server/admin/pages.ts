import "server-only";
import { cache } from "react";
import { hasDatabase } from "@/db";
import { getDb } from "@/db";
import { getCurrentSession } from "../auth/session";
import { checkAdmin } from "../auth/admin";
import { AppError } from "../errors";
import { adminCall, type AdminResult } from "./call";
import type { listOrders, getOrderDetail } from "./orders";
import type { listAdminProducts, getAdminProduct, inventoryList, stockHistory } from "./products";
import type { listCustomers, getCustomer, listCoupons, listReviews, listShipping, listAttributes } from "./catalog-admin";
import type { dashboard, report } from "./reports";
import type { healthCheck, versionCheck } from "./health";
import type { listAudit } from "./audit-log";
import { notConfiguredStatus, type DatabaseStatus } from "./database";
import type { getPageAdmin, listPagesAdmin } from "../pages/service";
import type { providerAdminView } from "../payments/config";
import type { listManualMethods } from "../payments/manual";
import type { totpStatus } from "../auth/admin";
import type { SiteConfig } from "@/config/site";

/**
 * Data loaders for the admin Server Components. Each one runs the full admin
 * check (session + ADMIN_EMAIL + role + Google + 2FA) through the same router
 * as /api/admin/*. They read request cookies, so render them inside <Suspense>.
 *
 * Every loader returns AdminResult<T>: { ok: true, data } or { ok: false, code, message }.
 * Route `code` in the UI:
 *   login_required | reauth  -> /signin?next=...
 *   not_admin | google_required -> sign-in page with an explanation
 *   2fa_setup_required       -> authenticator setup screen (adminStartTotpSetup action)
 *   2fa_required             -> authenticator code screen (adminVerifyTotp action)
 */

export type AdminGate =
  | { mode: "preview" }
  | { mode: "live"; user: { id: string; name: string; email: string }; totpEnabled: boolean }
  | { mode: "denied"; code: string; message: string };

/** The gate for the admin layout and every admin page (deduped per request). */
export const getAdminGate = cache(async (): Promise<AdminGate> => {
  if (!hasDatabase()) return { mode: "preview" };
  const session = await getCurrentSession();
  try {
    const r = await checkAdmin(getDb(), session);
    return { mode: "live", user: { id: r.user.id, name: r.user.name, email: r.user.email }, totpEnabled: r.totpEnabled };
  } catch (err) {
    if (err instanceof AppError) return { mode: "denied", code: err.code, message: err.message };
    throw err;
  }
});

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

export const adminMe = () => adminCall<{ email: string; twoFactor: R<typeof totpStatus> }>("GET", "me");
export const adminDashboard = () => adminCall<R<typeof dashboard>>("GET", "dashboard");
export const adminVisits = (days = 30) => adminCall<{ day: string; visitors: number }[]>("GET", "visits", { query: { days } });
export const adminHealth = () => adminCall<R<typeof healthCheck>>("GET", "health");
export const adminVersion = () => adminCall<R<typeof versionCheck>>("GET", "version");

export type OrdersQuery = {
  status?: string;
  paymentStatus?: string;
  provider?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
};
export const adminOrders = (q: OrdersQuery = {}) => adminCall<R<typeof listOrders>>("GET", "orders", { query: q });
export const adminOrder = (number: string) => adminCall<{ order: R<typeof getOrderDetail> }>("GET", `orders/by-number/${encodeURIComponent(number)}`);

export const adminProducts = (q: { search?: string; status?: string; category?: string; page?: number; pageSize?: number } = {}) =>
  adminCall<R<typeof listAdminProducts>>("GET", "products", { query: q });
export const adminProduct = (id: string) => adminCall<{ product: R<typeof getAdminProduct> }>("GET", `products/${encodeURIComponent(id)}`);
export const adminInventory = (q: { low?: boolean; search?: string } = {}) =>
  adminCall<R<typeof inventoryList>>("GET", "inventory", { query: { low: q.low ? 1 : undefined, search: q.search } });
export const adminStockHistory = (variantId: string) => adminCall<R<typeof stockHistory>>("GET", `inventory/${encodeURIComponent(variantId)}/history`);
export const adminCategories = () => adminCall<{ id: string; label: string; blurb: string; sort: number }[]>("GET", "categories");
export const adminAttributes = () => adminCall<R<typeof listAttributes>>("GET", "attributes");

export const adminCustomers = (q: { search?: string; page?: number; pageSize?: number } = {}) =>
  adminCall<R<typeof listCustomers>>("GET", "customers", { query: q });
export const adminCustomer = (id: string) => adminCall<R<typeof getCustomer>>("GET", `customers/${encodeURIComponent(id)}`);

export const adminCoupons = () => adminCall<R<typeof listCoupons>>("GET", "coupons");
/** rating = exact stars (1-5); pageSize up to 200 (default 25). */
export const adminReviews = (q: { status?: string; productId?: string; rating?: number; page?: number; pageSize?: number } = {}) =>
  adminCall<R<typeof listReviews>>("GET", "reviews", { query: q });
export const adminShipping = () => adminCall<R<typeof listShipping>>("GET", "shipping");
export const adminTax = () => adminCall<{ settings: unknown; rates: unknown[] }>("GET", "tax");
export const adminPayments = () => adminCall<R<typeof providerAdminView>>("GET", "payments");
export const adminManualPayments = () => adminCall<R<typeof listManualMethods>>("GET", "payments/manual");
export const adminReports = (q: { from?: string; to?: string; compare?: boolean } = {}) =>
  adminCall<R<typeof report>>("GET", "reports", { query: { from: q.from, to: q.to, compare: q.compare === false ? 0 : undefined } });
/**
 * Database status (Settings → Database). Without DATABASE_URL it answers { configured: false, kind: "not configured" }
 * instead of an error, so the page can say "Not configured". Never contains credentials.
 */
export async function adminDatabaseStatus(): Promise<AdminResult<DatabaseStatus>> {
  if (!hasDatabase()) return { ok: true, data: notConfiguredStatus() };
  return adminCall<DatabaseStatus>("GET", "database");
}

/** Store-owner pages (Admin → Pages). */
export const adminPages = () => adminCall<R<typeof listPagesAdmin>>("GET", "pages");
export const adminPage = (id: string) => adminCall<R<typeof getPageAdmin>>("GET", `pages/${encodeURIComponent(id)}`);

/** The full site config (Appearance editor). */
export const adminSite = () => adminCall<SiteConfig>("GET", "site");
export const adminSettings = () => adminCall<Record<string, unknown>>("GET", "settings");
/** Audit log viewer: filters by action prefix ("order."), entity, entityId, search (actor/action), from/to. */
export const adminAudit = (
  q: { action?: string; entity?: string; entityId?: string; search?: string; from?: string; to?: string; page?: number; pageSize?: number } = {},
) => adminCall<R<typeof listAudit>>("GET", "audit", { query: q });
export const adminSecurityEvents = () =>
  adminCall<{ id: string; type: string; email: string | null; userId: string | null; ip: string | null; detail: string | null; createdAt: string }[]>(
    "GET",
    "security-events",
  );

export type { AdminResult };
