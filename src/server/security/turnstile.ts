import "server-only";
import { AppError } from "../errors";

/**
 * Cloudflare Turnstile bot check. Enabled when TURNSTILE_SECRET_KEY is set
 * (the browser widget uses NEXT_PUBLIC_TURNSTILE_SITE_KEY). Sign-in and sign-up
 * are covered by Better Auth's captcha plugin (header `x-captcha-response`);
 * checkout calls this directly.
 */
export function turnstileEnabled() {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

export async function verifyTurnstile(token: string | undefined | null, ip?: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) throw new AppError("bot_check", "Please complete the security check", 400);
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, cache: "no-store" });
  const data = (await res.json().catch(() => ({ success: false }))) as { success: boolean };
  if (!data.success) throw new AppError("bot_check", "The security check failed. Please try again.", 400);
  return true;
}
