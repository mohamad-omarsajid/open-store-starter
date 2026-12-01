import { getTaxonomy } from "@/server/catalog/cached";
import { handle, json } from "@/server/http";

/** Categories and the generic attributes (labels editable in /admin). */
export const GET = handle(async () => json(await getTaxonomy(), { headers: { "cache-control": "public, max-age=60" } }));
