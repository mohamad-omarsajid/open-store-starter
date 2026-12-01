import { z } from "zod";
import { suggest } from "@/server/catalog/cached";
import { handle, json } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

const Query = z.string().trim().min(1).max(80);

/** Instant suggestions for the search box (debounce ~300 ms in the browser). */
export const GET = handle(async (req) => {
  await enforce(req, "search");
  const parsed = Query.safeParse(new URL(req.url).searchParams.get("q"));
  if (!parsed.success) return json({ products: [], total: 0, brands: [], categories: [] });
  return json(await suggest(parsed.data));
});
