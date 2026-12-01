import { getProductsByIds } from "@/server/catalog/cached";
import { handle, json } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

/** Card data for a set of product ids (used by the wishlist). */
export const GET = handle(async (req) => {
  await enforce(req, "read");
  const ids = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s.length <= 64)
    .slice(0, 100);
  return json({ products: await getProductsByIds(ids) });
});
