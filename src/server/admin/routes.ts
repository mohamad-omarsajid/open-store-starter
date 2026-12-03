import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { AppError, notFound } from "../errors";
import { invalidateCatalog } from "../cache";
import { disableTotp, enableTotp, startTotpSetup, totpStatus, verifyTotp } from "../auth/admin";
import { changeAdminPassword, hasAdminPassword } from "../auth/admin-password";
import { changeStatus, markPaidOffline, setTracking } from "../orders/service";
import { notifyOrder } from "../orders/notify";
import { providerAdminView, saveProviderSettings } from "../payments/config";
import { getBuiltinPlugin } from "../payments/plugins";
import { MANUAL_PREFIX, createManualMethod, deleteManualMethod, listManualMethods, manualMethodInput, updateManualMethod } from "../payments/manual";
import { replyToReview, setReviewStatus } from "../reviews/service";
import { getSetting, settingSchemas, updateSetting, type SettingKey } from "../settings";
import { uploadImageFromRequest } from "../uploads/images";
import { enforce, enforceKey } from "../security/rate-limit";
import { toCsv, parseCsv } from "./csv";
import { siteDefaults } from "@/config/site";
import { siteSettingSchema } from "../site-schema";
import { invalidateSite } from "../site";
import { patchOf } from "../validation";
import { csvResponse, htmlResponse, type AdminContext, type AdminRoute } from "./router";
import * as products from "./products";
import * as cat from "./catalog-admin";
import { getOrderDetail, invoiceHtml, listOrders, packingSlipHtml, refundOrder } from "./orders";
import { dashboard, report, reportRows, type ReportKind } from "./reports";
import { healthCheck, versionCheck } from "./health";
import { listAudit } from "./audit-log";
import { databaseRoundTrip, databaseStatus } from "./database";
import { deletePage, getPageAdmin, listPagesAdmin, pageInput, reorderPages, savePage } from "../pages/service";
import { invalidatePages } from "../pages/cached";

const page = (q: URLSearchParams, max = 100) => ({
  page: Math.max(1, Number(q.get("page") ?? 1) || 1),
  pageSize: Math.min(max, Math.max(1, Number(q.get("pageSize") ?? 25) || 25)),
});

function range(q: URLSearchParams) {
  const to = q.get("to") ? new Date(q.get("to")!) : new Date();
  const from = q.get("from") ? new Date(q.get("from")!) : new Date(to.getTime() - 30 * 86400_000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to) throw new AppError("bad_range", "Choose a valid date range", 400);
  if (to.getTime() - from.getTime() > 366 * 86400_000) throw new AppError("bad_range", "Ranges are limited to one year", 400);
  return { from, to };
}

function optionalDate(v: string | null) {
  if (!v) return undefined;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new AppError("bad_date", "Use a date like 2026-11-30", 400);
  return d;
}

const actor = (c: AdminContext) => `admin:${c.admin.email}`;
const codeBody = z.object({ code: z.string().trim().min(6).max(12).optional(), backupCode: z.string().trim().max(20).optional() });

export const adminRoutes: AdminRoute[] = [
  // ---------------- Session and 2FA ----------------
  {
    method: "GET",
    path: "me",
    allowWithoutTotp: true,
    allowPasswordChange: true,
    handler: async (c) => ({
      email: c.admin.email,
      passwordSet: await hasAdminPassword(c.db, c.admin.id),
      twoFactor: await totpStatus(c.db, c.admin.id, c.admin.sessionId),
    }),
  },
  {
    // Change the admin password (also the forced change after the first sign-in).
    method: "POST",
    path: "password",
    allowPasswordChange: true,
    handler: async (c) => {
      await enforce(c.req, "admin2fa", c.admin.id);
      await enforceKey("admin2fa", c.admin.id);
      const { current, next } = await c.body(z.object({ current: z.string().max(200), next: z.string().max(200) }));
      await changeAdminPassword(c.db, c.admin.id, c.admin.sessionId, current, next, c.req);
      await c.log("auth.password_changed");
      return { ok: true };
    },
  },
  {
    method: "POST",
    path: "2fa/setup",
    allowWithoutTotp: true,
    handler: async (c) => {
      const store = await getSetting(c.db, "store");
      const r = await startTotpSetup(c.db, { id: c.admin.id, email: c.admin.email }, `${store.name} admin`);
      await c.log("2fa.setup_started");
      return r; // { secret, uri } -> show as QR code once
    },
  },
  {
    method: "POST",
    path: "2fa/enable",
    allowWithoutTotp: true,
    handler: async (c) => {
      await enforce(c.req, "admin2fa", c.admin.id);
      const { code } = await c.body(z.object({ code: z.string().trim().min(6).max(8) }));
      const r = await enableTotp(c.db, c.admin.id, c.admin.sessionId, code);
      await updateSetting(c.db, "security", { adminTotpRequired: true });
      await c.log("2fa.enabled");
      return r;
    },
  },
  {
    method: "POST",
    path: "2fa/verify",
    allowWithoutTotp: true,
    handler: async (c) => {
      await enforce(c.req, "admin2fa", c.admin.id);
      await enforceKey("admin2fa", c.admin.id);
      const body = await c.body(codeBody);
      return verifyTotp(c.db, c.admin.id, c.admin.sessionId, body);
    },
  },
  {
    method: "POST",
    path: "2fa/disable",
    handler: async (c) => {
      await enforce(c.req, "admin2fa", c.admin.id);
      const { code } = await c.body(z.object({ code: z.string().trim().min(6).max(8), confirm: z.literal(true) }));
      const r = await disableTotp(c.db, c.admin.id, c.admin.sessionId, code);
      await c.log("2fa.disabled");
      return r;
    },
  },

  // ---------------- Dashboard, health, updates ----------------
  { method: "GET", path: "dashboard", handler: (c) => dashboard(c.db) },
  {
    method: "GET",
    path: "visits",
    handler: async (c) => {
      const days = Math.min(366, Math.max(1, Number(c.query.get("days") ?? 30) || 30));
      return c.db
        .execute(
          sql`
        select to_char(d, 'YYYY-MM-DD') as day,
          (select count(*)::int from site_visits v where v.day = to_char(d, 'YYYY-MM-DD')) as visitors
        from generate_series(current_date - ${days - 1}::int, current_date, interval '1 day') d order by d`,
        )
        .then((r) => (Array.isArray(r) ? r : ((r as { rows: unknown[] }).rows ?? [])));
    },
  },
  { method: "GET", path: "health", handler: (c) => healthCheck(c.db) },
  { method: "GET", path: "database", handler: (c) => databaseStatus(c.db) },
  {
    method: "POST",
    path: "database/test",
    handler: async (c) => {
      const r = await databaseRoundTrip(c.db);
      await c.log("database.test", "database", null, { ok: r.ok });
      return r;
    },
  },
  { method: "GET", path: "version", handler: () => versionCheck() },

  // ---------------- Products ----------------
  {
    method: "GET",
    path: "products",
    handler: (c) =>
      products.listAdminProducts(c.db, {
        search: c.query.get("search") ?? undefined,
        status: c.query.get("status") ?? undefined,
        categoryId: c.query.get("category") ?? undefined,
        ...page(c.query),
      }),
  },
  {
    method: "POST",
    path: "products",
    handler: async (c) => {
      const input = await c.body(products.productInput);
      const p = await products.createProduct(c.db, input, c.admin.id);
      await c.log("product.create", "product", p.id, { slug: p.slug });
      invalidateCatalog(p.slug);
      return { product: await products.getAdminProduct(c.db, p.id) };
    },
  },
  {
    method: "GET",
    path: "products/export",
    handler: async (c) => csvResponse("products.csv", toCsv(await products.exportProductsCsvRows(c.db), products.csvColumns)),
  },
  {
    method: "POST",
    path: "products/import",
    sensitive: true,
    handler: async (c) => {
      const { csv, dryRun } = await c.body(z.object({ csv: z.string().max(5_000_000), dryRun: z.boolean().default(true) }), { maxBytes: 5_500_000 });
      const result = await products.importProductsCsv(c.db, parseCsv(csv), { dryRun, actorUserId: c.admin.id });
      if (!dryRun) {
        await c.log("product.import", "product", null, { created: result.created, updated: result.updated, errors: result.errors.length });
        invalidateCatalog();
      }
      return result;
    },
  },
  {
    method: "POST",
    path: "products/bulk",
    sensitive: true,
    handler: async (c) => {
      const input = await c.body(products.bulkEditInput);
      const r = await products.bulkEdit(c.db, input, c.admin.id);
      await c.log("product.bulk_edit", "variant", null, { count: input.changes.length });
      invalidateCatalog();
      return r;
    },
  },
  { method: "GET", path: "products/:id", handler: async (c) => ({ product: await products.getAdminProduct(c.db, c.params.id) }) },
  {
    method: "PATCH",
    path: "products/:id",
    handler: async (c) => {
      const patch = await c.body(products.productPatch);
      const r = await products.updateProduct(c.db, c.params.id, patch, c.admin.id);
      await c.log("product.update", "product", c.params.id, { fields: Object.keys(patch) });
      invalidateCatalog(r.previousSlug, r.product.slug);
      return { product: await products.getAdminProduct(c.db, c.params.id) };
    },
  },
  {
    method: "POST",
    path: "products/:id/status",
    sensitive: true,
    handler: async (c) => {
      const { status } = await c.body(z.object({ status: z.enum(["draft", "active", "archived"]) }));
      const r = await products.updateProduct(c.db, c.params.id, { status }, c.admin.id);
      await c.log("product.status", "product", c.params.id, { status });
      invalidateCatalog(r.product.slug);
      return { ok: true, status };
    },
  },
  {
    method: "POST",
    path: "products/:id/archive",
    handler: async (c) => {
      const r = await products.updateProduct(c.db, c.params.id, { status: "archived" }, c.admin.id);
      await c.log("product.archive", "product", c.params.id);
      invalidateCatalog(r.product.slug);
      return { ok: true };
    },
  },
  {
    method: "POST",
    path: "uploads",
    handler: async (c) => {
      await enforce(c.req, "upload", c.admin.id);
      const img = await uploadImageFromRequest(c.req, { folder: "store", maxBytes: 8 * 1024 * 1024 });
      await c.log("image.upload", "image", img.publicId);
      return { url: img.url, width: img.width, height: img.height, publicId: img.publicId };
    },
  },

  // ---------------- Categories and attributes ----------------
  { method: "GET", path: "categories", handler: async (c) => c.db.select().from(s.categories).orderBy(s.categories.sort) },
  {
    method: "POST",
    path: "categories",
    handler: async (c) => {
      const row = await cat.upsertCategory(c.db, await c.body(cat.categoryInput));
      await c.log("category.save", "category", row.id);
      invalidateCatalog();
      return row;
    },
  },
  {
    method: "DELETE",
    path: "categories/:id",
    handler: async (c) => {
      await cat.deleteCategory(c.db, c.params.id);
      await c.log("category.delete", "category", c.params.id);
      invalidateCatalog();
      return { ok: true };
    },
  },
  {
    method: "POST",
    path: "categories/reorder",
    handler: async (c) => {
      const { ids } = await c.body(z.object({ ids: z.array(z.string().max(64)).max(200) }));
      await cat.reorderCategories(c.db, ids);
      await c.log("category.reorder", "category", null, { ids });
      invalidateCatalog();
      return { ok: true };
    },
  },
  { method: "GET", path: "attributes", handler: (c) => cat.listAttributes(c.db) },
  {
    method: "POST",
    path: "attributes/:key/values/reorder",
    handler: async (c) => {
      const { slugs } = await c.body(z.object({ slugs: z.array(z.string().max(64)).max(200) }));
      await cat.reorderAttributeValues(c.db, c.params.key, slugs);
      await c.log("attribute.reorder", "attribute", c.params.key, { slugs });
      invalidateCatalog();
      return { ok: true };
    },
  },
  {
    method: "POST",
    path: "attributes/:key",
    handler: async (c) => {
      const key = z
        .string()
        .regex(/^[a-z][a-z0-9_]{1,30}$/)
        .parse(c.params.key);
      const row = await cat.createAttribute(c.db, key, await c.body(cat.attributeInput));
      await c.log("attribute.create", "attribute", key);
      return row;
    },
  },
  {
    method: "PATCH",
    path: "attributes/:key",
    handler: async (c) => {
      const row = await cat.updateAttribute(c.db, c.params.key, await c.body(cat.attributeInput));
      await c.log("attribute.rename", "attribute", c.params.key, { label: row.label });
      invalidateCatalog();
      return row;
    },
  },
  {
    method: "POST",
    path: "attributes/:key/values",
    handler: async (c) => {
      const row = await cat.upsertAttributeValue(c.db, c.params.key, await c.body(cat.attributeValueInput));
      await c.log("attribute.value_save", "attribute", `${c.params.key}:${row.slug}`);
      invalidateCatalog();
      return row;
    },
  },
  {
    method: "DELETE",
    path: "attributes/:key/values/:slug",
    handler: async (c) => {
      await cat.deleteAttributeValue(c.db, c.params.key, c.params.slug);
      await c.log("attribute.value_delete", "attribute", `${c.params.key}:${c.params.slug}`);
      invalidateCatalog();
      return { ok: true };
    },
  },

  // ---------------- Inventory ----------------
  {
    method: "GET",
    path: "inventory",
    handler: (c) => products.inventoryList(c.db, { lowOnly: c.query.get("low") === "1", search: c.query.get("search") ?? undefined }),
  },
  {
    method: "POST",
    path: "inventory/:variantId/adjust",
    handler: async (c) => {
      const body = await c.body(
        z
          .object({
            delta: z.number().int().min(-1_000_000).max(1_000_000).optional(),
            set: z.number().int().min(0).max(1_000_000).optional(),
            reason: z.enum(["restock", "adjustment", "return"]).default("adjustment"),
            note: z.string().trim().max(300).optional(),
          })
          .refine((b) => (b.delta === undefined) !== (b.set === undefined), "Send either delta or set"),
      );
      const v = await products.adjustStock(c.db, { variantId: c.params.variantId, ...body, actorUserId: c.admin.id });
      await c.log("inventory.adjust", "variant", c.params.variantId, body);
      invalidateCatalog();
      return { variant: v };
    },
  },
  {
    method: "PATCH",
    path: "inventory/:variantId",
    handler: async (c) => {
      const { lowStockThreshold } = await c.body(z.object({ lowStockThreshold: z.number().int().min(0).max(100_000) }));
      const [v] = await c.db.update(s.variants).set({ lowStockThreshold }).where(eq(s.variants.id, c.params.variantId)).returning();
      if (!v) throw notFound("Variant not found");
      await c.log("inventory.threshold", "variant", v.id, { lowStockThreshold });
      return { variant: v };
    },
  },
  { method: "GET", path: "inventory/:variantId/history", handler: (c) => products.stockHistory(c.db, c.params.variantId) },

  // ---------------- Orders ----------------
  {
    method: "GET",
    path: "orders",
    handler: (c) =>
      listOrders(c.db, {
        status: c.query.get("status") ?? undefined,
        paymentStatus: c.query.get("paymentStatus") ?? undefined,
        provider: c.query.get("provider") ?? undefined,
        search: c.query.get("search") ?? undefined,
        from: optionalDate(c.query.get("from")),
        to: optionalDate(c.query.get("to")),
        ...page(c.query),
      }),
  },
  {
    method: "GET",
    path: "orders/export",
    handler: async (c) => {
      const r = range(c.query);
      const list = await listOrders(c.db, { ...r, page: 1, pageSize: 10_000 });
      return csvResponse("orders.csv", toCsv(list.items.map((o) => ({ ...o, total: (o.total / 100).toFixed(2) }))));
    },
  },
  {
    method: "GET",
    path: "orders/by-number/:number",
    handler: async (c) => {
      const o = await c.db.query.orders.findFirst({ where: eq(s.orders.number, c.params.number.toUpperCase()) });
      if (!o) throw notFound("Order not found");
      return { order: await getOrderDetail(c.db, o.id) };
    },
  },
  { method: "GET", path: "orders/:id", handler: async (c) => ({ order: await getOrderDetail(c.db, c.params.id) }) },
  {
    method: "POST",
    path: "orders/:id/status",
    handler: async (c) => {
      const body = await c.body(
        z.object({
          status: z.enum(["confirmed", "packed", "shipped", "delivered", "cancelled"]),
          note: z.string().trim().max(500).optional(),
          courier: z.string().trim().max(80).optional(),
          trackingNumber: z.string().trim().max(80).optional(),
        }),
      );
      const r = await changeStatus(c.db, c.params.id, body.status, { actor: actor(c), actorUserId: c.admin.id, ...body });
      await c.log("order.status", "order", c.params.id, { status: body.status });
      if (r.changed) {
        if (body.status === "cancelled") invalidateCatalog();
        await notifyOrder(c.db, c.params.id);
      }
      return { order: await getOrderDetail(c.db, c.params.id) };
    },
  },
  {
    method: "POST",
    path: "orders/:id/tracking",
    handler: async (c) => {
      const body = await c.body(z.object({ courier: z.string().trim().max(80).nullable(), trackingNumber: z.string().trim().max(80).nullable() }));
      await setTracking(c.db, c.params.id, body.courier || null, body.trackingNumber || null, actor(c));
      await c.log("order.tracking", "order", c.params.id, body);
      return { order: await getOrderDetail(c.db, c.params.id) };
    },
  },
  {
    method: "POST",
    path: "orders/:id/mark-paid",
    sensitive: true,
    handler: async (c) => {
      await markPaidOffline(c.db, c.params.id, actor(c));
      await c.log("order.mark_paid", "order", c.params.id);
      return { order: await getOrderDetail(c.db, c.params.id) };
    },
  },
  {
    method: "POST",
    path: "orders/:id/refund",
    sensitive: true,
    handler: async (c) => {
      const body = await c.body(
        z.object({ amount: z.number().int().positive().optional(), reason: z.string().trim().max(300).optional(), restock: z.boolean().default(false) }),
      );
      const r = await refundOrder(c.db, c.params.id, body, { userId: c.admin.id, email: c.admin.email });
      await c.log("order.refund", "order", c.params.id, { ...body, result: r.status });
      if (body.restock) invalidateCatalog();
      await notifyOrder(c.db, c.params.id);
      return { refund: r, order: await getOrderDetail(c.db, c.params.id) };
    },
  },
  { method: "GET", path: "orders/:id/invoice", handler: async (c) => htmlResponse(await invoiceHtml(c.db, c.params.id)) },
  { method: "GET", path: "orders/:id/packing-slip", handler: async (c) => htmlResponse(await packingSlipHtml(c.db, c.params.id)) },

  // ---------------- Customers ----------------
  { method: "GET", path: "customers", handler: (c) => cat.listCustomers(c.db, { search: c.query.get("search") ?? undefined, ...page(c.query) }) },
  { method: "GET", path: "customers/:id", handler: (c) => cat.getCustomer(c.db, c.params.id) },
  {
    method: "POST",
    path: "customers/:id/block",
    sensitive: true,
    handler: async (c) => {
      const { blocked, reason } = await c.body(z.object({ blocked: z.boolean(), reason: z.string().trim().max(300).optional() }));
      const r = await cat.setBlocked(c.db, c.params.id, blocked, reason);
      await c.log(blocked ? "customer.block" : "customer.unblock", "user", c.params.id, { reason });
      return r;
    },
  },

  // ---------------- Coupons ----------------
  { method: "GET", path: "coupons", handler: (c) => cat.listCoupons(c.db) },
  {
    method: "POST",
    path: "coupons",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const row = await cat.saveCoupon(c.db, await c.body(cat.couponInput));
      await c.log("coupon.create", "coupon", row.id, { code: row.code });
      return row;
    },
  },
  {
    method: "PUT",
    path: "coupons/:id",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const row = await cat.saveCoupon(c.db, await c.body(cat.couponInput), c.params.id);
      await c.log("coupon.update", "coupon", row.id, { code: row.code });
      return row;
    },
  },
  {
    method: "DELETE",
    path: "coupons/:id",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      // Used coupons are deactivated, not deleted, so reports keep their history.
      const [{ n }] = await c.db
        .select({ n: sql<number>`count(*)::int` })
        .from(s.couponRedemptions)
        .where(eq(s.couponRedemptions.couponId, c.params.id));
      if (n > 0) await c.db.update(s.coupons).set({ active: false }).where(eq(s.coupons.id, c.params.id));
      else await c.db.delete(s.coupons).where(eq(s.coupons.id, c.params.id));
      await c.log("coupon.delete", "coupon", c.params.id, { deactivatedOnly: n > 0 });
      return { ok: true, deactivated: n > 0 };
    },
  },

  // ---------------- Reviews ----------------
  {
    method: "GET",
    path: "reviews",
    handler: (c) =>
      cat.listReviews(c.db, {
        status: c.query.get("status") ?? undefined,
        productId: c.query.get("productId") ?? undefined,
        rating: c.query.get("rating") ? Number(c.query.get("rating")) : undefined,
        ...page(c.query, 200),
      }),
  },
  {
    method: "POST",
    path: "reviews/:id/status",
    handler: async (c) => {
      const { status } = await c.body(z.object({ status: z.enum(["approved", "hidden"]) }));
      const r = await setReviewStatus(c.db, c.params.id, status);
      await c.log(`review.${status}`, "review", r.id);
      invalidateCatalog();
      return r;
    },
  },
  {
    method: "POST",
    path: "reviews/:id/reply",
    handler: async (c) => {
      const { reply } = await c.body(z.object({ reply: z.string().trim().max(2000).nullable() }));
      const r = await replyToReview(c.db, c.params.id, reply || null);
      await c.log("review.reply", "review", r.id);
      invalidateCatalog();
      return r;
    },
  },

  // ---------------- Shipping ----------------
  { method: "GET", path: "shipping", handler: (c) => cat.listShipping(c.db) },
  {
    method: "POST",
    path: "shipping/zones",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const [z1] = await c.db
        .insert(s.shippingZones)
        .values(await c.body(cat.zoneInput))
        .returning();
      await c.log("shipping.zone_create", "shipping_zone", z1.id);
      return z1;
    },
  },
  {
    method: "PUT",
    path: "shipping/zones/:id",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const [z1] = await c.db
        .update(s.shippingZones)
        .set(await c.body(cat.zoneInput))
        .where(eq(s.shippingZones.id, c.params.id))
        .returning();
      if (!z1) throw notFound("Zone not found");
      await c.log("shipping.zone_update", "shipping_zone", z1.id);
      return z1;
    },
  },
  {
    method: "DELETE",
    path: "shipping/zones/:id",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      await c.db.delete(s.shippingZones).where(eq(s.shippingZones.id, c.params.id));
      await c.log("shipping.zone_delete", "shipping_zone", c.params.id);
      return { ok: true };
    },
  },
  {
    method: "POST",
    path: "shipping/zones/:id/rates",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const body = await c.body(cat.rateInput);
      const [r] = await c.db
        .insert(s.shippingRates)
        .values({ ...body, zoneId: c.params.id })
        .returning();
      await c.log("shipping.rate_create", "shipping_rate", r.id);
      return r;
    },
  },
  {
    method: "PUT",
    path: "shipping/rates/:id",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const [r] = await c.db
        .update(s.shippingRates)
        .set(await c.body(cat.rateInput))
        .where(eq(s.shippingRates.id, c.params.id))
        .returning();
      if (!r) throw notFound("Rate not found");
      await c.log("shipping.rate_update", "shipping_rate", r.id);
      return r;
    },
  },
  {
    method: "DELETE",
    path: "shipping/rates/:id",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      await c.db.delete(s.shippingRates).where(eq(s.shippingRates.id, c.params.id));
      await c.log("shipping.rate_delete", "shipping_rate", c.params.id);
      return { ok: true };
    },
  },

  // ---------------- Tax ----------------
  {
    method: "GET",
    path: "tax",
    handler: async (c) => ({ settings: await getSetting(c.db, "tax"), rates: await c.db.select().from(s.taxRates).orderBy(s.taxRates.country) }),
  },
  {
    method: "PATCH",
    path: "tax",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const r = await updateSetting(c.db, "tax", await c.body(patchOf(settingSchemas.tax)));
      await c.log("tax.settings", "settings", "tax", r);
      return r;
    },
  },
  {
    method: "POST",
    path: "tax/rates",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      const body = await c.body(cat.taxRateInput);
      const existing = await c.db.query.taxRates.findFirst({
        where: and(eq(s.taxRates.country, body.country), body.region ? eq(s.taxRates.region, body.region) : sql`${s.taxRates.region} is null`),
      });
      const [r] = existing
        ? await c.db.update(s.taxRates).set(body).where(eq(s.taxRates.id, existing.id)).returning()
        : await c.db
            .insert(s.taxRates)
            .values({ ...body, region: body.region ?? null })
            .returning();
      await c.log("tax.rate_save", "tax_rate", r.id, body);
      return r;
    },
  },
  {
    method: "DELETE",
    path: "tax/rates/:id",
    // Changes what customers pay: needs a fresh 2FA check.
    sensitive: true,
    handler: async (c) => {
      await c.db.delete(s.taxRates).where(eq(s.taxRates.id, c.params.id));
      await c.log("tax.rate_delete", "tax_rate", c.params.id);
      return { ok: true };
    },
  },

  // ---------------- Payments ----------------
  { method: "GET", path: "payments", handler: (c) => providerAdminView(c.db) },
  // Owner-defined offline methods (bank transfer, wallet transfer...). Ids look like "manual:<slug>".
  { method: "GET", path: "payments/manual", handler: (c) => listManualMethods(c.db) },
  {
    method: "POST",
    path: "payments/manual",
    sensitive: true,
    handler: async (c) => {
      const body = await c.body(manualMethodInput, { maxBytes: 8 * 1024 });
      const m = await createManualMethod(c.db, body);
      await c.log("payments.manual_create", "payment_provider", m.id, { name: m.name, enabled: m.enabled });
      return { method: m, methods: await listManualMethods(c.db) };
    },
  },
  {
    method: "PUT",
    path: "payments/manual/:slug",
    sensitive: true,
    handler: async (c) => {
      const id = `${MANUAL_PREFIX}${c.params.slug}`;
      const body = await c.body(manualMethodInput, { maxBytes: 8 * 1024 });
      const m = await updateManualMethod(c.db, id, body);
      await c.log("payments.manual_update", "payment_provider", m.id, { name: m.name, enabled: m.enabled });
      return { method: m, methods: await listManualMethods(c.db) };
    },
  },
  {
    method: "DELETE",
    path: "payments/manual/:slug",
    sensitive: true,
    handler: async (c) => {
      const id = `${MANUAL_PREFIX}${c.params.slug}`;
      await deleteManualMethod(c.db, id);
      await c.log("payments.manual_delete", "payment_provider", id);
      return { ok: true, methods: await listManualMethods(c.db) };
    },
  },
  {
    method: "PUT",
    path: "payments/:id",
    sensitive: true,
    handler: async (c) => {
      // Built-in gateways only; manual methods have their own routes above.
      if (!getBuiltinPlugin(c.params.id)) throw notFound("Unknown payment provider");
      const body = await c.body(z.object({ enabled: z.boolean().optional(), values: z.record(z.string().max(60), z.unknown()).optional() }));
      const r = await saveProviderSettings(c.db, c.params.id, body);
      // Never log secret values: only which fields changed.
      await c.log("payments.update", "payment_provider", c.params.id, { enabled: body.enabled, fields: Object.keys(body.values ?? {}) });
      return { ...r, providers: await providerAdminView(c.db) };
    },
  },

  // ---------------- Reports ----------------
  { method: "GET", path: "reports", handler: (c) => report(c.db, range(c.query), { compare: c.query.get("compare") !== "0" }) },
  {
    method: "GET",
    path: "reports/:kind/export",
    handler: async (c) => {
      const kind = z.enum(["sales", "products", "categories", "payments", "coupons", "customers"]).parse(c.params.kind) as ReportKind;
      return csvResponse(`report-${kind}.csv`, toCsv(await reportRows(c.db, kind, range(c.query))));
    },
  },

  // ---------------- Site (Appearance: brand, theme, home page, navigation, footer, SEO) ----------------
  { method: "GET", path: "site", handler: (c) => getSetting(c.db, "site") },
  {
    method: "PUT",
    path: "site",
    handler: async (c) => {
      // Full replace: missing keys fall back to the defaults, then everything is validated.
      const body = await c.body(z.record(z.string().max(40), z.unknown()));
      const before = await getSetting(c.db, "site");
      const saved = await updateSetting(c.db, "site", siteSettingSchema.parse(body));
      const changed = (Object.keys(saved) as (keyof typeof saved)[]).filter((k) => JSON.stringify(saved[k]) !== JSON.stringify(before[k]));
      await c.log("site.update", "settings", "site", { sections: changed });
      invalidateSite();
      if (changed.includes("brand")) invalidateCatalog();
      return saved;
    },
  },
  {
    method: "POST",
    path: "site/reset",
    handler: async (c) => {
      const { part } = await c.body(
        z.object({ part: z.enum(["intro", "brand", "theme", "announcement", "hero", "homepage", "navigation", "footer", "seo", "copy"]) }),
      );
      const current = await getSetting(c.db, "site");
      const saved = await updateSetting(c.db, "site", { ...current, [part]: siteDefaults[part] });
      await c.log("site.reset", "settings", "site", { part });
      invalidateSite();
      return saved;
    },
  },

  // ---------------- Pages (About us, FAQ...) ----------------
  { method: "GET", path: "pages", handler: (c) => listPagesAdmin(c.db) },
  {
    method: "POST",
    path: "pages",
    handler: async (c) => {
      const row = await savePage(c.db, await c.body(pageInput));
      await c.log("page.create", "page", row.id, { slug: row.slug });
      invalidatePages();
      return row;
    },
  },
  {
    method: "POST",
    path: "pages/reorder",
    handler: async (c) => {
      const { ids } = await c.body(z.object({ ids: z.array(z.string().max(64)).max(500) }));
      await reorderPages(c.db, ids);
      await c.log("page.reorder", "page", null, { ids });
      invalidatePages();
      return { ok: true };
    },
  },
  { method: "GET", path: "pages/:id", handler: (c) => getPageAdmin(c.db, c.params.id) },
  {
    method: "PUT",
    path: "pages/:id",
    handler: async (c) => {
      const row = await savePage(c.db, await c.body(pageInput), c.params.id);
      await c.log("page.update", "page", row.id, { slug: row.slug, published: row.published });
      invalidatePages();
      return row;
    },
  },
  {
    method: "DELETE",
    path: "pages/:id",
    handler: async (c) => {
      const r = await deletePage(c.db, c.params.id);
      await c.log("page.delete", "page", c.params.id, r);
      invalidatePages();
      return { ok: true };
    },
  },

  // ---------------- Settings ----------------
  {
    method: "GET",
    path: "settings",
    handler: async (c) => {
      const keys = Object.keys(settingSchemas) as SettingKey[];
      const out: Record<string, unknown> = {};
      for (const k of keys) out[k] = await getSetting(c.db, k);
      return out;
    },
  },
  {
    method: "PATCH",
    path: "settings/:key",
    sensitive: true,
    handler: async (c) => {
      const key = z.enum(Object.keys(settingSchemas) as [SettingKey, ...SettingKey[]]).parse(c.params.key);
      const patch = await c.body(z.record(z.string().max(60), z.unknown()));
      if (key === "security" && patch.adminTotpRequired === false) {
        throw new AppError("use_2fa_disable", "Turn two-factor off with POST /api/admin/2fa/disable (needs a code and confirmation)", 400);
      }
      const r = await updateSetting(c.db, key, patch);
      await c.log("settings.update", "settings", key, { fields: Object.keys(patch) });
      if (key === "site" || key === "store" || key === "maintenance") invalidateSite();
      if (key === "store" || key === "currency") invalidateCatalog();
      return r;
    },
  },

  // ---------------- Audit and security log ----------------
  {
    method: "GET",
    path: "audit",
    handler: (c) =>
      listAudit(c.db, {
        action: c.query.get("action")?.slice(0, 60) || undefined,
        entity: c.query.get("entity")?.slice(0, 60) || undefined,
        entityId: c.query.get("entityId")?.slice(0, 80) || undefined,
        search: c.query.get("search")?.slice(0, 80) || undefined,
        from: optionalDate(c.query.get("from")),
        to: optionalDate(c.query.get("to")),
        ...page(c.query, 200),
      }),
  },
  { method: "GET", path: "security-events", handler: async (c) => c.db.select().from(s.authEvents).orderBy(desc(s.authEvents.createdAt)).limit(200) },
];
