import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { captcha } from "better-auth/plugins";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { sendEmail } from "../email/send";
import { linkEmail } from "../email/templates";
import { getSetting } from "../settings";
import { adminEmail, isAdminEmail } from "./admin-email";
import { logAuthEvent } from "./events";

const LOCK_AFTER = 5; // failed password attempts...
const LOCK_WINDOW_MIN = 15; // ...within this many minutes...
const LOCK_FOR_MIN = 15; // ...lock the email for this long.

const lower = (e: unknown) => (typeof e === "string" ? e.trim().toLowerCase() : "");
const ipOf = (headers?: Headers | null) => headers?.get("x-forwarded-for")?.split(",")[0]?.trim() || headers?.get("x-real-ip") || null;

async function storeName() {
  try {
    return (await getSetting(getDb(), "store")).name;
  } catch {
    return "Store";
  }
}

async function isLocked(email: string) {
  const row = await getDb().query.loginFailure.findFirst({ where: eq(s.loginFailure.email, email) });
  return Boolean(row?.lockedUntil && row.lockedUntil > new Date());
}

async function recordFailure(email: string) {
  const db = getDb();
  await db
    .insert(s.loginFailure)
    .values({ email, count: 1, firstFailedAt: new Date() })
    .onConflictDoUpdate({
      target: s.loginFailure.email,
      set: {
        // Start a new window if the previous one is old.
        count: sql`case when ${s.loginFailure.firstFailedAt} < now() - make_interval(mins => ${LOCK_WINDOW_MIN}) then 1 else ${s.loginFailure.count} + 1 end`,
        firstFailedAt: sql`case when ${s.loginFailure.firstFailedAt} < now() - make_interval(mins => ${LOCK_WINDOW_MIN}) then now() else ${s.loginFailure.firstFailedAt} end`,
      },
    });
  await db
    .update(s.loginFailure)
    .set({ lockedUntil: sql`now() + make_interval(mins => ${LOCK_FOR_MIN})` })
    .where(and(eq(s.loginFailure.email, email), sql`${s.loginFailure.count} >= ${LOCK_AFTER}`));
}

function createAuth() {
  const db = getDb();
  const appUrl = (process.env.BETTER_AUTH_URL ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const google =
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, prompt: "select_account" as const } }
      : {};

  return betterAuth({
    appName: "Store",
    baseURL: appUrl,
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: [
      appUrl,
      ...(process.env.TRUSTED_ORIGINS?.split(",")
        .map((o) => o.trim())
        .filter(Boolean) ?? []),
    ],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: s.user, session: s.session, account: s.account, verification: s.verification, rateLimit: s.rateLimit },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      requireEmailVerification: process.env.REQUIRE_EMAIL_VERIFICATION === "true",
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, url }) {
        // The admin signs in with Google only: never issue a password for that account.
        if (isAdminEmail(user.email)) {
          await logAuthEvent({ type: "admin_password_reset_refused", email: user.email });
          return;
        }
        const name = await storeName();
        await sendEmail({
          to: user.email,
          ...linkEmail(name, "Reset your password", "Someone asked to reset the password for this email.", url, "Choose a new password"),
        });
      },
    },
    emailVerification: {
      sendOnSignUp: process.env.REQUIRE_EMAIL_VERIFICATION === "true",
      autoSignInAfterVerification: true,
      async sendVerificationEmail({ user, url }) {
        const name = await storeName();
        await sendEmail({
          to: user.email,
          ...linkEmail(name, "Confirm your email", "Confirm this email address to finish creating your account.", url, "Confirm email"),
        });
      },
    },
    socialProviders: google,
    account: {
      accountLinking: {
        enabled: true,
        // Google proves email ownership; Better Auth still requires the local row to be verified first.
        trustedProviders: ["google"],
      },
    },
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "customer", returned: true },
        blocked: { type: "boolean", input: false, defaultValue: false, returned: true },
      },
      deleteUser: {
        enabled: true,
        async beforeDelete(user) {
          if (isAdminEmail(user.email)) throw new APIError("FORBIDDEN", { message: "The store admin account can't be deleted here" });
          // Keep order totals for the books, drop the personal data.
          await db
            .update(s.orders)
            .set({
              email: "deleted@invalid",
              shippingAddress: { name: "Deleted customer", line1: "", city: "", postcode: "", country: "ZZ" } as s.AddressJson,
              customerNote: null,
            })
            .where(eq(s.orders.userId, user.id));
          await db.update(s.reviews).set({ authorName: "Former customer" }).where(eq(s.reviews.userId, user.id));
          await logAuthEvent({ type: "account_deleted", userId: user.id });
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // No cookie cache: a block or role change applies on the next request.
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: process.env.NODE_ENV !== "test",
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60 * 10, max: 5 },
        "/request-password-reset": { window: 60 * 10, max: 3 },
        "/sign-in/social": { window: 60, max: 10 },
      },
    },
    advanced: {
      cookiePrefix: "store",
      useSecureCookies: appUrl.startsWith("https://"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      // Set by src/proxy.ts from trusted headers only (X-Forwarded-For alone can be faked).
      ipAddress: { ipAddressHeaders: ["x-store-client-ip"] },
    },
    databaseHooks: {
      user: {
        create: {
          async before(user, ctx) {
            const email = lower(user.email);
            if (isAdminEmail(email)) {
              // Only a Google sign-in may create the admin account.
              if (!ctx?.path?.startsWith("/callback/")) {
                await logAuthEvent({ type: "admin_signup_refused", email, ip: ipOf(ctx?.request?.headers) });
                return false;
              }
              // The provider must vouch for the address before it gets admin rights.
              if (!user.emailVerified) {
                await logAuthEvent({ type: "admin_unverified_email_refused", email, ip: ipOf(ctx?.request?.headers) });
                return false;
              }
              return { data: { ...user, email, role: "admin" } };
            }
            return { data: { ...user, email, role: "customer", blocked: false } };
          },
        },
      },
      session: {
        create: {
          async before(session, ctx) {
            const u = await db.query.user.findFirst({ where: eq(s.user.id, session.userId) });
            if (!u) return false;
            if (u.blocked) {
              await logAuthEvent({ type: "blocked_login", userId: u.id, email: u.email, ip: ipOf(ctx?.request?.headers) });
              return false;
            }
            if (isAdminEmail(u.email) && !ctx?.path?.startsWith("/callback/")) {
              // Admin email signing in any way other than Google: refuse on the server.
              await logAuthEvent({ type: "admin_non_google_login_refused", userId: u.id, email: u.email, ip: ipOf(ctx?.request?.headers) });
              return false;
            }
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const path = ctx.path;
        if (path !== "/sign-in/email" && path !== "/sign-up/email" && path !== "/request-password-reset") return;
        const email = lower((ctx.body as { email?: string } | undefined)?.email);
        if (!email) return;
        if (isAdminEmail(email)) {
          await logAuthEvent({ type: `admin_${path.slice(1).replace(/\//g, "_")}_refused`, email, ip: ipOf(ctx.headers) });
          if (path === "/request-password-reset") return ctx.json({ status: true });
          // Same answer as any wrong password / taken email, so the admin email can't be singled out.
          if (path === "/sign-in/email") throw new APIError("UNAUTHORIZED", { message: "Invalid email or password", code: "INVALID_EMAIL_OR_PASSWORD" });
          throw new APIError("UNPROCESSABLE_ENTITY", { message: "User already exists. Use another email.", code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" });
        }
        if (path === "/sign-in/email" && (await isLocked(email))) {
          await logAuthEvent({ type: "locked_login", email, ip: ipOf(ctx.headers) });
          throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Try again in 15 minutes or reset your password." });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const email = lower((ctx.body as { email?: string } | undefined)?.email);
        if (!email) return;
        const returned = ctx.context.returned;
        if (returned instanceof APIError) {
          if (returned.status === "UNAUTHORIZED") {
            await recordFailure(email);
            await logAuthEvent({ type: "login_failed", email, ip: ipOf(ctx.headers) });
          }
        } else {
          await db.delete(s.loginFailure).where(eq(s.loginFailure.email, email));
        }
      }),
    },
    plugins: [
      ...(process.env.TURNSTILE_SECRET_KEY
        ? [
            captcha({
              provider: "cloudflare-turnstile",
              secretKey: process.env.TURNSTILE_SECRET_KEY,
              endpoints: ["/sign-up/email", "/sign-in/email", "/request-password-reset"],
            }),
          ]
        : []),
      nextCookies(), // must be last
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const g = globalThis as unknown as { __storeAuth?: Auth };

/** Lazily built so importing this file never needs a database (e.g. during `next build`). */
export function getAuth(): Auth {
  g.__storeAuth ??= createAuth();
  return g.__storeAuth;
}

export { adminEmail };
