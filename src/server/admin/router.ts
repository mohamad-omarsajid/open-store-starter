import "server-only";
import { cache } from "react";
import type { ZodType } from "zod";
import { bumpLiveVersion } from "../live";
import { getDb } from "@/db";
import type { DB } from "@/db/types";
import { checkAdmin, type AdminCheckOptions } from "../auth/admin";
import { getSessionFrom } from "../auth/session";
import { AppError, notFound } from "../errors";
import { clientIp, errorResponse, json, readJson, requireDatabase } from "../http";
import { audit } from "../audit";
import { enforce } from "../security/rate-limit";

/**
 * Every /api/admin/* request enters here, so no admin endpoint can skip the guard:
 * session + ADMIN_EMAIL + admin role + Google account + 2FA (fresh for sensitive ones).
 */

export type AdminContext = {
  req: Request;
  db: DB;
  admin: { id: string; email: string; sessionId: string };
  params: Record<string, string>;
  query: URLSearchParams;
  ip: string;
  body: <T>(schema: ZodType<T>, opts?: { maxBytes?: number }) => Promise<T>;
  /** Writes to the admin audit log. */
  log: (action: string, entity?: string, entityId?: string | null, data?: unknown) => Promise<void>;
};

export type AdminRoute = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string; // e.g. "orders/:id/status"
  sensitive?: boolean;
  allowWithoutTotp?: boolean;
  allowPasswordChange?: boolean;
  handler: (ctx: AdminContext) => Promise<Response | unknown>;
};

/**
 * Reads (GET) in one page render share one admin check; React's cache lasts a single
 * render, and changes (POST, PATCH, …) always run the check fresh.
 */
const checkAdminForRead = cache(
  (db: DB, session: Awaited<ReturnType<typeof getSessionFrom>>, sensitive?: boolean, allowWithoutTotp?: boolean, allowPasswordChange?: boolean) =>
    checkAdmin(db, session, { sensitive, allowWithoutTotp, allowPasswordChange }),
);

function match(pattern: string, segments: string[]) {
  const parts = pattern.split("/").filter(Boolean);
  if (parts.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].startsWith(":")) params[parts[i].slice(1)] = decodeURIComponent(segments[i]);
    else if (parts[i] !== segments[i]) return null;
  }
  return params;
}

export function createAdminHandler(routes: AdminRoute[]) {
  return async (req: Request, segments: string[]) => {
    try {
      requireDatabase();
      const method = req.method.toUpperCase();
      let found: { route: AdminRoute; params: Record<string, string> } | null = null;
      let pathExists = false;
      for (const route of routes) {
        const params = match(route.path, segments);
        if (!params) continue;
        pathExists = true;
        if (route.method === method) {
          found = { route, params };
          break;
        }
      }
      // Check the admin before saying anything about which endpoints exist.
      const db = getDb();
      const session = await getSessionFrom(req.headers);
      const opts: AdminCheckOptions = { sensitive: found?.route.sensitive, allowWithoutTotp: found?.route.allowWithoutTotp, allowPasswordChange: found?.route.allowPasswordChange };
      const admin =
        method === "GET" ? await checkAdminForRead(db, session, opts.sensitive, opts.allowWithoutTotp, opts.allowPasswordChange) : await checkAdmin(db, session, opts);
      await enforce(req, "admin", admin.user.id);
      if (!found) throw pathExists ? new AppError("method_not_allowed", "Method not allowed", 405) : notFound("No such admin endpoint");

      const ip = clientIp(req);
      const ctx: AdminContext = {
        req,
        db,
        admin: { id: admin.user.id, email: admin.user.email, sessionId: admin.sessionId },
        params: found.params,
        query: new URL(req.url).searchParams,
        ip,
        body: (schema, opts) => readJson(req, schema, opts),
        log: (action, entity, entityId, data) =>
          audit(db, { actorUserId: admin.user.id, actorEmail: admin.user.email, action, entity, entityId: entityId ?? null, data, ip }),
      };
      const result = await found.route.handler(ctx);
      // Any successful change: open shop pages pick it up within seconds (see /api/live).
      if (method !== "GET" && method !== "HEAD") await bumpLiveVersion(db).catch(() => {});
      if (result instanceof Response) {
        result.headers.set("cache-control", "no-store");
        return result;
      }
      return json(result ?? { ok: true });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/** Helper for CSV downloads. */
export function csvResponse(filename: string, csv: string) {
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename.replace(/[^a-z0-9._-]/gi, "_")}"`,
    },
  });
}

export function htmlResponse(html: string) {
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:",
    },
  });
}
