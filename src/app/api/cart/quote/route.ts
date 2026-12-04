import { randomBytes } from "node:crypto";
import { getDb, hasDatabase } from "@/db";
import { GUEST_CART_COOKIE, deleteGuestCart, isGuestCartId, recordGuestCart } from "@/server/cart/service";
import { z } from "zod";
import { quoteCart } from "@/server/catalog/cached";
import { afterResponse, handle, hasAnalyticsConsent, json, readCookie, readJson } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";

/**
 * The browser sends only variant ids and quantities.
 * Prices, stock limits and delivery are worked out here (never cached).
 */
const Body = z.object({
  lines: z.array(z.object({ variantId: z.string().max(64), qty: z.number().int().min(1).max(99) })).max(50),
});

export const POST = handle(async (req) => {
  await enforce(req, "quote");
  const body = await readJson(req, Body).catch(() => null);
  if (!body) return json({ error: "Invalid cart" }, { status: 400 });
  const quote = await quoteCart(body.lines);
  const res = json(quote);
  const signedIn = /(?:^|;\s*)(?:__Secure-)?store\.session_token=/.test(req.headers.get("cookie") ?? "");
  const consent = hasAnalyticsConsent(req);
  const oldCid = readCookie(req, GUEST_CART_COOKIE);
  if (!consent && oldCid) {
    // Consent withdrawn: drop the id cookie and forget its snapshot.
    res.headers.append("set-cookie", `${GUEST_CART_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
    if (hasDatabase() && isGuestCartId(oldCid)) await afterResponse(() => deleteGuestCart(getDb(), oldCid).catch(() => undefined));
  }
  if (hasDatabase() && !signedIn && consent) {
    // Anonymous cart snapshot for the abandoned-cart report (random id cookie, no personal data).
    let cid = readCookie(req, GUEST_CART_COOKIE);
    if (!isGuestCartId(cid)) {
      cid = randomBytes(18).toString("base64url");
      const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
      res.headers.append("set-cookie", `${GUEST_CART_COOKIE}=${cid}; Path=/; Max-Age=${60 * 60 * 24 * 60}; HttpOnly; SameSite=Lax${secure}`);
    }
    const sellable = body.lines.filter((l) => quote.lines.some((q) => q.variantId === l.variantId && q.available));
    const id = cid;
    await afterResponse(() => recordGuestCart(getDb(), id, sellable, quote.subtotal).catch((err) => console.error("[guest-cart]", err)));
  }
  return res;
});
