/**
 * The visitor's IP address, as far as it can be trusted. Used for rate limits and logs.
 *
 * X-Forwarded-For is a list the client can start themselves: "fake, fake, <real>".
 * Each proxy in front of the store appends the address it saw, so only the
 * entries added by our own proxies are trustworthy, counted from the right.
 *
 *  - CLIENT_IP_HEADER: a header your host sets and clients can't, e.g.
 *    "cf-connecting-ip" (Cloudflare) or "x-vercel-forwarded-for" (Vercel). Used first.
 *  - TRUSTED_PROXY_HOPS (default 1): how many proxies sit in front of the store.
 *    1 = one load balancer / Vercel / nginx; the right-most entry is used.
 *
 * Works in both the proxy (edge) and route handlers: no Node APIs.
 */
export function pickClientIp(headers: Headers, env: Record<string, string | undefined> = process.env): string {
  const custom = env.CLIENT_IP_HEADER?.trim().toLowerCase();
  if (custom) {
    const v = headers.get(custom)?.split(",")[0]?.trim();
    if (v) return v;
  }
  const hops = Math.max(1, Math.min(10, Number(env.TRUSTED_PROXY_HOPS ?? 1) || 1));
  const list = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (list.length) return list[Math.max(0, list.length - hops)];
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/** Request header the proxy sets (overwriting anything the client sent) with the trusted IP. */
export const CLIENT_IP_HEADER_NAME = "x-store-client-ip";
