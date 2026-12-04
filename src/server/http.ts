import "server-only";
import { after } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";
import { hasDatabase } from "@/db";
import { CLIENT_IP_HEADER_NAME, pickClientIp } from "./client-ip";

/**
 * Route handler plumbing: every API route is wrapped in `handle`, which turns
 * AppError into a clean JSON error and hides everything else behind a 500.
 */

export type ApiError = { error: { code: string; message: string; details?: unknown } };

export function json(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
  return Response.json(data, { ...init, headers });
}

export function errorResponse(err: unknown) {
  // Let Next.js handle its own control-flow errors (prerender bail-out, redirect, notFound).
  unstable_rethrow(err);
  if (err instanceof AppError) {
    const headers: Record<string, string> = {};
    if (err.status === 429 && typeof err.details === "object" && err.details && "retryAfter" in err.details) {
      headers["retry-after"] = String((err.details as { retryAfter: number }).retryAfter);
    }
    return json({ error: { code: err.code, message: err.message, details: err.details } } satisfies ApiError, { status: err.status, headers });
  }
  if (err instanceof ZodError) {
    return json(
      {
        error: {
          code: "invalid_input",
          message: "Please check the highlighted fields",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      } satisfies ApiError,
      { status: 400 },
    );
  }
  console.error("[api] unhandled error:", err);
  return json({ error: { code: "server_error", message: "Something went wrong. Please try again." } } satisfies ApiError, { status: 500 });
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

export function handle<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

const MAX_BODY = 256 * 1024;

/** Parses and validates a JSON body with Zod. Rejects bodies over 256 KB (or opts.maxBytes). */
export async function readJson<T>(req: Request, schema: ZodType<T>, opts: { maxBytes?: number } = {}): Promise<T> {
  const max = opts.maxBytes ?? MAX_BODY;
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > max) throw new AppError("too_large", "Request is too large", 413);
  const text = await req.text();
  if (text.length > max) throw new AppError("too_large", "Request is too large", 413);
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new AppError("invalid_json", "Request body must be JSON", 400);
  }
  return schema.parse(body);
}

export function readQuery<T>(req: Request, schema: ZodType<T>): T {
  const url = new URL(req.url);
  return schema.parse(Object.fromEntries(url.searchParams.entries()));
}

/** Visitor IP for rate limits and logs. Set by src/proxy.ts from trusted headers only (see client-ip.ts). */
export function clientIp(req: Request) {
  return req.headers.get(CLIENT_IP_HEADER_NAME) || pickClientIp(req.headers);
}

export function requireDatabase() {
  if (!hasDatabase()) {
    throw new AppError("not_configured", "The store database isn't set up yet (DATABASE_URL). See docs/BACKEND.md.", 503);
  }
}

export function readCookie(req: Request, name: string) {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

/**
 * Optional (non-essential) tracking needs consent under UK/EU rules. The consent banner sets
 * cookie `store_consent` to a comma list of granted purposes, e.g. "analytics" or "necessary,analytics".
 */
export const CONSENT_COOKIE = "store_consent";
export function hasAnalyticsConsent(req: Request) {
  const v = readCookie(req, CONSENT_COOKIE);
  return Boolean(
    v &&
    decodeURIComponent(v)
      .split(",")
      .map((x) => x.trim())
      .includes("analytics"),
  );
}

/**
 * Bookkeeping that the answer doesn't depend on (snapshots, cleanup) runs after the response
 * is sent, so the shopper never waits for it. Outside a request (tests, scripts) it runs now.
 */
export async function afterResponse(task: () => Promise<unknown>): Promise<void> {
  try {
    after(task);
  } catch {
    await task();
  }
}
