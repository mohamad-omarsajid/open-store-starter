"use client";

/**
 * Small typed fetch helpers for the browser. Every price, total and status comes
 * back from the server; the browser only sends ids, quantities and choices.
 * All calls are same-origin (required by the CSRF check in src/proxy.ts).
 */

export type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(path, {
    ...rest,
    credentials: "same-origin",
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (data as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, e?.code ?? "error", e?.message ?? "Something went wrong", e?.details);
  }
  return data as T;
}

/** Call once after sign-in with the device cart + wishlist; use the returned lists from then on. */
export function mergeGuestState(cart: { variantId: string; qty: number }[], wishlist: string[]) {
  return api<{ cart: { variantId: string; qty: number }[]; wishlist: string[] }>("/api/merge", {
    method: "POST",
    json: { cart, wishlist },
  });
}

/** Random key generated once per checkout attempt (reuse it when retrying the same attempt). */
export function newCheckoutKey() {
  return crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
}
