import { getSessionFrom, publicUser } from "@/server/auth/session";
import { handle, json } from "@/server/http";

/** The signed-in user (or null). `isAdmin` drives the account-menu admin link (decision 1c). */
export const GET = handle(async (req) => {
  const session = await getSessionFrom(req.headers);
  const user = publicUser(session);
  return json({ user, adminPath: user?.isAdmin ? process.env.ADMIN_PATH || "/admin" : null });
});
