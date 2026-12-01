/**
 * Search-ready text: lowercased, accent-free, punctuation-free words.
 * Shared by the seed, admin product writes and the query parser, so the
 * stored field and the query are normalised the same way.
 */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildSearchText(p: {
  name: string;
  brand?: string | null;
  categoryLabel?: string | null;
  tags?: string[];
  keywords?: string[];
  attributeLabels?: string[];
}): string {
  return normalize([p.name, p.brand ?? "", p.categoryLabel ?? "", ...(p.tags ?? []), ...(p.keywords ?? []), ...(p.attributeLabels ?? [])].join(" "));
}

/** Words safe to put into a to_tsquery expression (letters and digits only). */
export function tsWords(text: string): string[] {
  return normalize(text)
    .split(" ")
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((w) => w.length > 0)
    .slice(0, 8);
}

export type ParsedQuery = { text: string; min?: number; max?: number };

/**
 * Pulls a price range out of a search query: "under 20", "below £15",
 * "over 30", "10-20", "10 to 20". Prices are whole base-currency units.
 */
export function parsePriceQuery(q: string): ParsedQuery {
  let rest = q;
  let min: number | undefined;
  let max: number | undefined;
  const num = String.raw`[£$€₨]?\s*(?:rs\.?\s*)?(\d+(?:\.\d+)?)`;
  const under = rest.match(new RegExp(String.raw`(?:^|\s)(?:under|below|less than|cheaper than|max|<)\s*${num}`, "i"));
  if (under) {
    max = Number(under[1]);
    rest = rest.replace(under[0], " ");
  }
  const over = rest.match(new RegExp(String.raw`(?:^|\s)(?:over|above|more than|min|from|>)\s*${num}`, "i"));
  if (over) {
    min = Number(over[1]);
    rest = rest.replace(over[0], " ");
  }
  const range = rest.match(new RegExp(String.raw`${num}\s*(?:-|to|–)\s*${num}`, "i"));
  if (range) {
    min = Number(range[1]);
    max = Number(range[2]);
    rest = rest.replace(range[0], " ");
  }
  if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
  return { text: normalize(rest), min, max };
}
