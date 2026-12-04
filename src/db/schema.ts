/**
 * Database schema (PostgreSQL, Drizzle ORM).
 *
 * Conventions
 * - Ids are text. Seed rows keep their readable ids ("p1"); new rows get a UUID.
 * - Money is an integer in minor units (pence/cents/paisa) of the store's base currency,
 *   unless a column says otherwise (orders store the charged currency separately).
 * - Nothing here is product-specific: "department" / "range" are rows in `attributes`.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

// ============================================================================
// Auth (Better Auth core tables + our additions)
// ============================================================================

export const userRole = pgEnum("user_role", ["customer", "admin"]);

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: userRole("role").notNull().default("customer"),
  blocked: boolean("blocked").notNull().default(false),
  blockedReason: text("blocked_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Better Auth's own rate-limit storage (rateLimit.storage = "database"). */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: doublePrecision("last_request").notNull(),
});

/** Admin authenticator app (TOTP). Secret is encrypted at rest. */
export const adminTotp = pgTable("admin_totp", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  secretEnc: text("secret_enc").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  /** sha256 hashes of unused one-time backup codes */
  backupCodes: jsonb("backup_codes").$type<string[]>().notNull().default([]),
  lastUsedStep: integer("last_used_step"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A 2FA check passed inside one session (step-up). */
export const adminStepUp = pgTable("admin_step_up", {
  sessionId: text("session_id")
    .primaryKey()
    .references(() => session.id, { onDelete: "cascade" }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
});

/**
 * A session that passed the admin password (POST /api/admin-login). Only these
 * sessions reach the admin; a Google or customer sign-in with the same email does not.
 */
export const adminPasswordSession = pgTable("admin_password_session", {
  sessionId: text("session_id")
    .primaryKey()
    .references(() => session.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

/** Failed sign-in tracking for lockout. */
export const loginFailure = pgTable("login_failure", {
  email: text("email").primaryKey(),
  count: integer("count").notNull().default(0),
  firstFailedAt: timestamp("first_failed_at", { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

/** Our own API rate limiter (used when RATE_LIMIT_STORE=database). */
export const apiRateLimit = pgTable("api_rate_limit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
});

// ============================================================================
// Catalog
// ============================================================================

export const categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey(), // slug, used in URLs (?cat=tshirts)
    label: text("label").notNull(),
    blurb: text("blurb").notNull().default(""),
    photo: text("photo"),
    parentId: text("parent_id"),
    sort: integer("sort").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    /** comma-separated */
    seoKeywords: text("seo_keywords"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("categories_parent_idx").on(t.parentId)],
);

/**
 * Generic, renamable product attributes. The demo store has two:
 * key "audience" (shown as "Department": Men, Women, Juniors) and key "stage" (shown as "Range").
 * Another store can relabel them (e.g. "Collection", "Season").
 */
export const attributes = pgTable("attributes", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  sort: integer("sort").notNull().default(0),
  filterable: boolean("filterable").notNull().default(true),
});

export const attributeValues = pgTable(
  "attribute_values",
  {
    id: text("id").primaryKey(),
    attributeId: text("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    label: text("label").notNull(),
    single: text("single"),
    photo: text("photo"),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [uniqueIndex("attribute_values_attr_slug_uq").on(t.attributeId, t.slug)],
);

export const productStatus = pgEnum("product_status", ["draft", "active", "archived"]);

export type ProductArtJson = {
  kind: string;
  color: string;
  accent: string;
  panel: string;
  photo?: string;
  photoAlt?: string;
  photo2?: string;
};

export const products = pgTable(
  "products",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    brand: text("brand").notNull().default(""),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    status: productStatus("status").notNull().default("active"),
    summary: text("summary").notNull().default(""),
    description: text("description").notNull().default(""),
    details: jsonb("details").$type<string[]>().notNull().default([]),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    keywords: text("keywords")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    optionName: text("option_name").notNull().default("Option"),
    art: jsonb("art").$type<ProductArtJson>(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    /** comma-separated */
    seoKeywords: text("seo_keywords"),
    ratingAvg: doublePrecision("rating_avg").notNull().default(0),
    reviewCount: integer("review_count").notNull().default(0),
    popularity: integer("popularity").notNull().default(0),
    /** shown in the home page "Featured" section and ?featured=1 */
    featured: boolean("featured").notNull().default(false),
    /** Search-ready field: lowercased name, brand, category, tags, keywords, attribute labels. */
    searchText: text("search_text").notNull().default(""),
    searchVector: tsvector("search_vector").generatedAlwaysAs(sql`to_tsvector('simple'::regconfig, "search_text")`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    index("products_status_idx").on(t.status),
    index("products_brand_idx").on(t.brand),
    index("products_search_vector_idx").using("gin", t.searchVector),
    index("products_search_trgm_idx").using("gin", sql`${t.searchText} gin_trgm_ops`),
  ],
);

export const productAttributeValues = pgTable(
  "product_attribute_values",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    valueId: text("value_id")
      .notNull()
      .references(() => attributeValues.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.productId, t.valueId] }), index("pav_value_idx").on(t.valueId)],
);

export const productImages = pgTable(
  "product_images",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    publicId: text("public_id"),
    alt: text("alt").notNull(),
    width: integer("width"),
    height: integer("height"),
    sort: integer("sort").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("product_images_product_idx").on(t.productId)],
);

export const variants = pgTable(
  "variants",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    sku: text("sku").notNull().unique(),
    price: integer("price").notNull(),
    compareAt: integer("compare_at"),
    stock: integer("stock").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    weightGrams: integer("weight_grams").notNull().default(0),
    sort: integer("sort").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("variants_product_idx").on(t.productId),
    check("variants_stock_nonneg", sql`${t.stock} >= 0`),
    check("variants_price_nonneg", sql`${t.price} >= 0`),
  ],
);

export const stockReason = pgEnum("stock_reason", ["seed", "order", "order_cancelled", "restock", "adjustment", "import", "return"]);

/** Stock history: who changed what, when. */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    variantId: text("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    stockAfter: integer("stock_after").notNull(),
    reason: stockReason("reason").notNull(),
    orderId: text("order_id"),
    actorUserId: text("actor_user_id"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("stock_movements_variant_idx").on(t.variantId, t.createdAt)],
);

// ============================================================================
// Customers, carts, wishlists
// ============================================================================

export const addresses = pgTable(
  "addresses",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    line1: text("line1").notNull(),
    line2: text("line2"),
    city: text("city").notNull(),
    region: text("region"),
    postcode: text("postcode").notNull().default(""),
    country: text("country").notNull(), // ISO 3166-1 alpha-2
    phone: text("phone"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("addresses_user_idx").on(t.userId)],
);

export const carts = pgTable(
  "carts",
  {
    id: id(),
    userId: text("user_id")
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // Abandoned-cart report and count filter by date.
  (t) => [index("carts_updated_idx").on(t.updatedAt)],
);

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: text("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    addedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.variantId] }), check("cart_items_qty_pos", sql`${t.qty} > 0`)],
);

export const wishlistItems = pgTable(
  "wishlist_items",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

// ============================================================================
// Coupons
// ============================================================================

export const couponType = pgEnum("coupon_type", ["percent", "fixed", "free_shipping"]);

export const coupons = pgTable(
  "coupons",
  {
    id: id(),
    code: text("code").notNull(), // stored upper-case
    description: text("description"),
    type: couponType("type").notNull(),
    /** percent: 1-100. fixed: minor units. free_shipping: ignored. */
    value: integer("value").notNull().default(0),
    minSubtotal: integer("min_subtotal").notNull().default(0),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    usageLimit: integer("usage_limit"),
    perCustomerLimit: integer("per_customer_limit"),
    usedCount: integer("used_count").notNull().default(0),
    productIds: text("product_ids")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    categoryIds: text("category_ids")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("coupons_code_uq").on(t.code)],
);

export const couponRedemptions = pgTable(
  "coupon_redemptions",
  {
    id: id(),
    couponId: text("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    orderId: text("order_id").notNull(),
    amount: integer("amount").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("coupon_redemptions_coupon_user_idx").on(t.couponId, t.userId), uniqueIndex("coupon_redemptions_order_uq").on(t.orderId)],
);

// ============================================================================
// Shipping and tax
// ============================================================================

export const shippingZones = pgTable("shipping_zones", {
  id: id(),
  name: text("name").notNull(),
  /** ISO alpha-2 codes. "*" means rest of world. */
  countries: text("countries").array().notNull(),
  sort: integer("sort").notNull().default(0),
  createdAt: createdAt(),
});

export const shippingRateType = pgEnum("shipping_rate_type", ["flat", "weight"]);

export const shippingRates = pgTable(
  "shipping_rates",
  {
    id: id(),
    zoneId: text("zone_id")
      .notNull()
      .references(() => shippingZones.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: shippingRateType("type").notNull().default("flat"),
    /** flat: the price. weight: base price. */
    price: integer("price").notNull().default(0),
    /** weight: added per started kilogram */
    perKg: integer("per_kg").notNull().default(0),
    /** Free when the discounted subtotal reaches this. */
    freeOver: integer("free_over"),
    minWeightGrams: integer("min_weight_grams"),
    maxWeightGrams: integer("max_weight_grams"),
    etaDays: text("eta_days"),
    active: boolean("active").notNull().default(true),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("shipping_rates_zone_idx").on(t.zoneId)],
);

export const taxRates = pgTable(
  "tax_rates",
  {
    id: id(),
    country: text("country").notNull(),
    region: text("region"), // null = whole country
    name: text("name").notNull().default("Tax"),
    /** basis points: 2000 = 20% */
    rateBps: integer("rate_bps").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("tax_rates_country_region_uq").on(t.country, t.region)],
);

// ============================================================================
// Settings and payment providers
// ============================================================================

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

export const paymentProviders = pgTable("payment_providers", {
  id: text("id").primaryKey(), // plugin id: "stripe", "paypal", "cod"
  enabled: boolean("enabled").notNull().default(false),
  /** Non-secret settings (shown back in the admin form). */
  publicSettings: jsonb("public_settings").$type<Record<string, unknown>>().notNull().default({}),
  /** AES-256-GCM encrypted JSON of secret settings. Never returned in full. */
  secretSettingsEnc: text("secret_settings_enc"),
  sort: integer("sort").notNull().default(0),
  updatedAt: updatedAt(),
});

// ============================================================================
// Orders
// ============================================================================

export const orderStatus = pgEnum("order_status", ["placed", "confirmed", "packed", "shipped", "delivered", "cancelled", "refunded"]);

export const paymentStatus = pgEnum("payment_status", ["unpaid", "pending", "paid", "failed", "partially_refunded", "refunded"]);

export type AddressJson = {
  name: string;
  line1: string;
  line2?: string | null;
  city: string;
  region?: string | null;
  postcode: string;
  country: string;
  phone?: string | null;
};

export const orders = pgTable(
  "orders",
  {
    id: id(),
    number: text("number").notNull().unique(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    status: orderStatus("status").notNull().default("placed"),
    paymentStatus: paymentStatus("payment_status").notNull().default("unpaid"),
    paymentProvider: text("payment_provider").notNull(),
    paymentRef: text("payment_ref"),
    baseCurrency: text("base_currency").notNull(),
    /** Amounts in base-currency minor units */
    subtotal: integer("subtotal").notNull(),
    discount: integer("discount").notNull().default(0),
    shipping: integer("shipping").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    total: integer("total").notNull(),
    refunded: integer("refunded").notNull().default(0),
    /** What the gateway charges: currency + minor units in that currency. */
    chargeCurrency: text("charge_currency").notNull(),
    chargeTotal: integer("charge_total").notNull(),
    fxRate: doublePrecision("fx_rate").notNull().default(1),
    pricesIncludeTax: boolean("prices_include_tax").notNull().default(true),
    couponId: text("coupon_id"),
    couponCode: text("coupon_code"),
    shippingAddress: jsonb("shipping_address").$type<AddressJson>().notNull(),
    shippingRateId: text("shipping_rate_id"),
    shippingMethod: text("shipping_method").notNull().default(""),
    weightGrams: integer("weight_grams").notNull().default(0),
    courier: text("courier"),
    trackingNumber: text("tracking_number"),
    customerNote: text("customer_note"),
    /** Client-generated key so a double-click never creates two orders. */
    idempotencyKey: text("idempotency_key").unique(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // A customer's orders, newest first (account page, customer list, abandoned-cart check).
    index("orders_user_created_idx").on(t.userId, t.createdAt),
    index("orders_status_idx").on(t.status),
    index("orders_created_idx").on(t.createdAt),
    index("orders_email_idx").on(t.email),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id"),
    variantId: text("variant_id"),
    categoryId: text("category_id"),
    name: text("name").notNull(),
    variantLabel: text("variant_label").notNull(),
    sku: text("sku").notNull(),
    unitPrice: integer("unit_price").notNull(),
    qty: integer("qty").notNull(),
    lineTotal: integer("line_total").notNull(),
    discount: integer("discount").notNull().default(0),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_product_idx").on(t.productId)],
);

/** Status timeline. One row per change; the customer sees these. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: orderStatus("status"),
    paymentStatus: paymentStatus("payment_status"),
    note: text("note"),
    /** "system" | "customer" | "admin" | "webhook:<provider>" */
    actor: text("actor").notNull().default("system"),
    visibleToCustomer: boolean("visible_to_customer").notNull().default(true),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)],
);

/** Every gateway event we accepted. Unique per provider + event id = idempotent webhooks. */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: id(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    orderId: text("order_id"),
    amount: integer("amount"),
    currency: text("currency"),
    outcome: text("outcome").notNull().default("applied"),
    payload: jsonb("payload"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payment_events_provider_event_uq").on(t.provider, t.eventId)],
);

export const refundStatus = pgEnum("refund_status", ["pending", "succeeded", "failed"]);

export const refunds = pgTable(
  "refunds",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** base-currency minor units */
    amount: integer("amount").notNull(),
    chargeAmount: integer("charge_amount").notNull(),
    reason: text("reason"),
    status: refundStatus("status").notNull().default("pending"),
    providerRef: text("provider_ref"),
    restock: boolean("restock").notNull().default(false),
    actorUserId: text("actor_user_id"),
    createdAt: createdAt(),
  },
  (t) => [index("refunds_order_idx").on(t.orderId)],
);

// ============================================================================
// Reviews
// ============================================================================

export const reviewStatus = pgEnum("review_status", ["pending", "approved", "hidden"]);

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    orderId: text("order_id"),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    photos: text("photos")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: reviewStatus("status").notNull().default("approved"),
    adminReply: text("admin_reply"),
    adminReplyAt: timestamp("admin_reply_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("reviews_product_idx").on(t.productId, t.status),
    uniqueIndex("reviews_product_user_uq").on(t.productId, t.userId),
    check("reviews_rating_range", sql`${t.rating} between 1 and 5`),
  ],
);

// ============================================================================
// Audit and analytics
// ============================================================================

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorUserId: text("actor_user_id"),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    entity: text("entity"),
    entityId: text("entity_id"),
    data: jsonb("data"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt), index("audit_log_entity_idx").on(t.entity, t.entityId), index("audit_log_action_idx").on(t.action)],
);

/** Security events (failed logins, refused admin attempts). */
export const authEvents = pgTable(
  "auth_events",
  {
    id: id(),
    type: text("type").notNull(),
    email: text("email"),
    userId: text("user_id"),
    ip: text("ip"),
    detail: text("detail"),
    createdAt: createdAt(),
  },
  (t) => [index("auth_events_created_idx").on(t.createdAt)],
);

/** One row per visitor per day (hashed, no personal data) for conversion rate. */
export const siteVisits = pgTable(
  "site_visits",
  {
    day: text("day").notNull(), // YYYY-MM-DD (UTC)
    visitorHash: text("visitor_hash").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.visitorHash] })],
);

/**
 * Guest carts (device-stored) seen by the server when they are priced, for the
 * abandoned-cart report. Keyed by a random cookie id; no personal data.
 */
export const guestCarts = pgTable(
  "guest_carts",
  {
    id: text("id").primaryKey(),
    lines: jsonb("lines").$type<{ variantId: string; qty: number }[]>().notNull().default([]),
    subtotal: integer("subtotal").notNull().default(0),
    itemCount: integer("item_count").notNull().default(0),
    /** Set when the shopper signs in (their account cart takes over in the report). */
    userId: text("user_id"),
    convertedOrderId: text("converted_order_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("guest_carts_updated_idx").on(t.updatedAt)],
);

/**
 * Store-owner pages (About us, Delivery & returns, FAQ...). Body is plain text:
 * paragraphs separated by a blank line (no HTML, no markdown).
 */
export const pages = pgTable(
  "pages",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    published: boolean("published").notNull().default(false),
    showInFooter: boolean("show_in_footer").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("pages_published_idx").on(t.published, t.sort)],
);

/**
 * When the shop last changed through the admin (one row, id "store"). Open shop pages
 * check it every few seconds and refresh themselves when it moves (see /api/live).
 */
export const liveVersion = pgTable("live_version", {
  id: text("id").primaryKey(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
});
