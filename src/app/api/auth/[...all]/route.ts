import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth/auth";
import { hasDatabase } from "@/db";

/**
 * Better Auth endpoints: /api/auth/sign-up/email, /sign-in/email, /sign-in/social,
 * /callback/google, /sign-out, /get-session, /request-password-reset, /reset-password,
 * /delete-user, ... Call them through src/lib/auth-client.ts from the browser.
 */
function notConfigured() {
  return Response.json({ error: { code: "not_configured", message: "Sign-in needs DATABASE_URL and BETTER_AUTH_SECRET" } }, { status: 503 });
}

export async function GET(req: Request) {
  if (!hasDatabase()) return notConfigured();
  return toNextJsHandler(getAuth()).GET(req);
}

export async function POST(req: Request) {
  if (!hasDatabase()) return notConfigured();
  return toNextJsHandler(getAuth()).POST(req);
}
