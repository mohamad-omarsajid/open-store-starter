import "server-only";
import { cache } from "react";
import { headers as nextHeaders } from "next/headers";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, hasDatabase } from "@/db";
import * as s from "@/db/schema";
import { forbidden, unauthorized } from "../errors";
import { getAuth } from "./auth";
import { isAdminEmail } from "./admin-email";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: "customer" | "admin";
  blocked: boolean;
};

export type CurrentSession = {
  user: SessionUser;
  session: { id: string; createdAt: Date; expiresAt: Date };
};

/** Reads the session from request headers. Returns null for guests. */
export async function getSessionFrom(headers: Headers): Promise<CurrentSession | null> {
  if (!hasDatabase()) return null;
  const cookie = headers.get("cookie");
  return cookie ? sessionForCookie(cookie) : null;
}

/**
 * One lookup per page render: an admin page loads several things through the admin
 * router, and each one used to look the session up again (~0.3 s each). React's cache
 * lasts for a single server render only, so a sign-out or block applies on the next request.
 */
const sessionForCookie = cache(async (cookie: string): Promise<CurrentSession | null> => {
  const res = await getAuth().api.getSession({ headers: new Headers({ cookie }) });
  if (!res) return null;
  // Role and block flag come from the database on every call: Better Auth reads the user row
  // with the session (cookie cache is off in auth.ts, and both fields are "returned").
  // Only if they are somehow missing is the user looked up again.
  const r = res.user as typeof res.user & { role?: SessionUser["role"]; blocked?: boolean };
  const u =
    r.role !== undefined && typeof r.blocked === "boolean"
      ? { ...r, role: r.role, blocked: r.blocked, image: r.image ?? null }
      : await getDb().query.user.findFirst({ where: eq(s.user.id, res.user.id) });
  if (!u) return null;
  return {
    user: {
      id: u.id,
      name: u.name,
      email: u.email,
      emailVerified: u.emailVerified,
      image: u.image,
      role: u.role,
      blocked: u.blocked,
    },
    session: { id: res.session.id, createdAt: new Date(res.session.createdAt), expiresAt: new Date(res.session.expiresAt) },
  };
});

/** For Server Components and Server Actions (reads next/headers; render inside <Suspense>). */
export async function getCurrentSession(): Promise<CurrentSession | null> {
  // Per-request only: the session check reads the clock (expiry), which Next.js
  // refuses during prerendering unless the render is marked as request-time first.
  await connection();
  return getSessionFrom(await nextHeaders());
}

/** Signed-in, not blocked customer (or the admin) — or throws 401/403. */
export async function requireCustomer(headers: Headers): Promise<CurrentSession> {
  const s = await getSessionFrom(headers);
  if (!s) throw unauthorized("Please sign in to continue", "login_required");
  if (s.user.blocked) throw forbidden("This account is blocked. Contact the store.", "blocked");
  return s;
}

/** Narrow, browser-safe view of the user (for the account menu). */
export function publicUser(s: CurrentSession | null) {
  if (!s) return null;
  return {
    id: s.user.id,
    name: s.user.name,
    email: s.user.email,
    image: s.user.image,
    emailVerified: s.user.emailVerified,
    // Decision 1c: the account menu shows the admin link only to the admin.
    isAdmin: s.user.role === "admin" && isAdminEmail(s.user.email),
  };
}
