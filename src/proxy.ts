import { NextResponse, type NextRequest } from "next/server";
import { isAdminSession, maintenanceEnabled } from "./server/maintenance-gate";
import { CLIENT_IP_HEADER_NAME, pickClientIp } from "./server/client-ip";

/**
 * Runs before every request (Next.js 16 "proxy", formerly middleware).
 *
 * 1. Security headers on every response: CSP, HSTS, X-Frame-Options, Referrer-Policy...
 *    The CSP has no nonce so pages stay static/cacheable (Cache Components);
 *    inline scripts Next.js needs are allowed with 'unsafe-inline'.
 * 2. CSRF: state-changing /api requests must come from this site's own origin.
 *    Webhooks (signed by the gateway), cron (bearer secret) and Better Auth
 *    (checks origins itself) are exempt.
 * 4. Maintenance mode (settings.maintenance.enabled): storefront pages answer 503 with
 *    /maintenance; the admin, sign-in and every /api route keep working.
 * 3. Secret admin path (decision 1b): with ADMIN_PATH=/manage-x7k2 the admin UI
 *    lives at /manage-x7k2 and /admin answers 404. This only hides it from bots;
 *    the real protection is the server-side admin check on every admin request.
 */

const isDev = process.env.NODE_ENV !== "production";

function csp() {
  const extraImg = (process.env.CSP_IMG_HOSTS ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .join(" ");
  const extraConnect = (process.env.CSP_CONNECT_HOSTS ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .join(" ");
  const turnstile = "https://challenges.cloudflare.com";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${turnstile}${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://images.unsplash.com https://res.cloudinary.com ${extraImg}`.trim(),
    "font-src 'self' data:",
    `connect-src 'self' ${turnstile} https://images.unsplash.com https://res.cloudinary.com${isDev ? " ws: wss:" : ""} ${extraConnect}`.trim(),
    `frame-src ${turnstile} https://js.stripe.com https://*.paypal.com`,
    "media-src 'self' https:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com https://*.paypal.com https://accounts.google.com https://sandbox.jazzcash.com.pk https://payments.jazzcash.com.pk",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

const CSP = csp();

function secure(res: NextResponse) {
  res.headers.set("Content-Security-Policy", CSP);
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(self), interest-cohort=()");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  if (!isDev) res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  return res;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_EXEMPT = ["/api/webhooks/", "/api/auth/", "/api/cron/"];
/** Exact paths a payment gateway posts to from the buyer's browser (verified by the gateway's signature). */
const CSRF_EXEMPT_EXACT = new Set(["/api/payments/jazzcash/return"]);

function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  if (!origin || origin === "null") return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const expected = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const allowed = new Set([
    expected,
    ...(process.env.TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim().replace(/^https?:\/\//, ""))
      .filter(Boolean),
  ]);
  if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).host);
  return allowed.has(host);
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Locally stored uploads (no Cloudinary): /uploads/<name> is served by /api/files/<name>.
  if (pathname.startsWith("/uploads/")) {
    const url = req.nextUrl.clone();
    url.pathname = `/api/files/${pathname.slice("/uploads/".length)}`;
    return secure(NextResponse.rewrite(url));
  }

  if (pathname.startsWith("/api/")) {
    if (!SAFE_METHODS.has(req.method) && !CSRF_EXEMPT_EXACT.has(pathname) && !CSRF_EXEMPT.some((p) => pathname.startsWith(p)) && !sameOrigin(req)) {
      return secure(NextResponse.json({ error: { code: "csrf", message: "Cross-site request refused" } }, { status: 403 }));
    }
    // Rate limits key on this header: overwrite whatever the client sent.
    const headers = new Headers(req.headers);
    headers.set(CLIENT_IP_HEADER_NAME, pickClientIp(req.headers));
    return secure(NextResponse.next({ request: { headers } }));
  }

  const adminPath = (process.env.ADMIN_PATH ?? "").replace(/\/+$/, "");
  if (adminPath && adminPath !== "/admin" && adminPath.startsWith("/")) {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      // Hide the default path; the page itself is still guarded server-side.
      return secure(new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain" } }));
    }
    if (pathname === adminPath || pathname.startsWith(`${adminPath}/`)) {
      const rest = pathname.slice(adminPath.length);
      const url = req.nextUrl.clone();
      url.pathname = `/admin${rest}`;
      return secure(NextResponse.rewrite(url));
    }
  }

  // 4. Maintenance mode: shoppers get a 503 page; the admin (and sign-in) keep working.
  if (!MAINTENANCE_EXEMPT.some((x) => pathname === x || pathname.startsWith(`${x}/`)) && (await maintenanceEnabled())) {
    const cookie = req.cookies.get("__Secure-store.session_token")?.value ?? req.cookies.get("store.session_token")?.value;
    if (!(await isAdminSession(cookie))) {
      const url = req.nextUrl.clone();
      url.pathname = "/maintenance";
      url.search = "";
      const res = NextResponse.rewrite(url, { status: 503 });
      res.headers.set("Retry-After", "600");
      res.headers.set("Cache-Control", "no-store");
      return secure(res);
    }
  }

  return secure(NextResponse.next());
}

/** Paths that stay open during maintenance (admin, sign-in, the page itself). /api is never blocked here. */
const MAINTENANCE_EXEMPT = ["/admin", "/signin", "/maintenance", ...(process.env.ADMIN_PATH ? [process.env.ADMIN_PATH.replace(/\/+$/, "")] : [])];

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?)$).*)",
    },
    "/uploads/:path*",
  ],
};
