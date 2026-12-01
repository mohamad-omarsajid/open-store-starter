import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rows } from "@/db/types";
import { AppError } from "../errors";
import { clientIp } from "../http";

/**
 * Fixed-window rate limiter. In memory by default (one Node process, e.g. one
 * Hostinger app). Set RATE_LIMIT_STORE=database when running more than one
 * instance so all of them share the counters.
 */
type Bucket = { count: number; resetAt: number };
const g = globalThis as unknown as { __rl?: Map<string, Bucket> };
const memory = (g.__rl ??= new Map());

function sweep(now: number) {
  if (memory.size < 5000) return;
  for (const [k, b] of memory) if (b.resetAt <= now) memory.delete(k);
}

export async function hit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number }> {
  const now = Date.now();
  if (process.env.RATE_LIMIT_STORE === "database") {
    const r = rows<{ count: number; window_start: Date }>(
      await getDb().execute(sql`
        insert into api_rate_limit (key, count, window_start) values (${key}, 1, now())
        on conflict (key) do update set
          count = case when api_rate_limit.window_start < now() - make_interval(secs => ${windowSec}) then 1 else api_rate_limit.count + 1 end,
          window_start = case when api_rate_limit.window_start < now() - make_interval(secs => ${windowSec}) then now() else api_rate_limit.window_start end
        returning count, window_start`),
    )[0];
    const reset = new Date(r.window_start).getTime() + windowSec * 1000;
    return { ok: r.count <= limit, retryAfter: Math.max(1, Math.ceil((reset - now) / 1000)) };
  }
  sweep(now);
  const b = memory.get(key);
  if (!b || b.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return { ok: true, retryAfter: 0 };
  }
  b.count += 1;
  return { ok: b.count <= limit, retryAfter: Math.max(1, Math.ceil((b.resetAt - now) / 1000)) };
}

export const limits = {
  search: { limit: 60, windowSec: 60 },
  coupon: { limit: 10, windowSec: 60 },
  checkout: { limit: 10, windowSec: 60 },
  quote: { limit: 60, windowSec: 60 },
  track: { limit: 10, windowSec: 60 },
  review: { limit: 5, windowSec: 3600 },
  write: { limit: 60, windowSec: 60 },
  admin2fa: { limit: 5, windowSec: 60 },
  admin: { limit: 300, windowSec: 60 },
  visit: { limit: 30, windowSec: 60 },
  upload: { limit: 30, windowSec: 600 },
  read: { limit: 120, windowSec: 60 },
} as const;

/**
 * Throws 429 when `key` (an admin id, an order number...) is over the limit,
 * whatever IP the requests come from. Use it next to enforce() for guessable secrets.
 */
export async function enforceKey(bucket: keyof typeof limits, key: string) {
  const { limit, windowSec } = limits[bucket];
  const r = await hit(`${bucket}:key:${key}`, limit, windowSec);
  if (!r.ok) throw new AppError("rate_limited", "Too many requests. Please wait a moment.", 429, { retryAfter: r.retryAfter });
}

/** Throws 429 when the caller (IP + optional user) is over the limit for this bucket. */
export async function enforce(req: Request, bucket: keyof typeof limits, extraKey = "") {
  const { limit, windowSec } = limits[bucket];
  const r = await hit(`${bucket}:${clientIp(req)}:${extraKey}`, limit, windowSec);
  if (!r.ok) throw new AppError("rate_limited", "Too many requests. Please wait a moment.", 429, { retryAfter: r.retryAfter });
}
