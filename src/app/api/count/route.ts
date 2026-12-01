import { countProducts } from "@/server/catalog/cached";
import { parseFilters } from "@/lib/filters";
import { handle, json } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

/** Live result count for the filter sheet. */
export const GET = handle(async (req) => {
  await enforce(req, "search");
  const params = Object.fromEntries(new URL(req.url).searchParams.entries());
  return json({ count: await countProducts(parseFilters(params)) });
});
