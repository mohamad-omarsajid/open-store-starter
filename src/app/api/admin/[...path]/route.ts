import { createAdminHandler } from "@/server/admin/router";
import { adminRoutes } from "@/server/admin/routes";

/**
 * All admin APIs: /api/admin/<module>/... (see docs/BACKEND.md for the full list).
 * Every request is checked on the server (session + ADMIN_EMAIL + admin role +
 * Google account + 2FA) before any route runs.
 */
const run = createAdminHandler(adminRoutes);

type Ctx = { params: Promise<{ path: string[] }> };
const handler = async (req: Request, { params }: Ctx) => run(req, (await params).path);

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
