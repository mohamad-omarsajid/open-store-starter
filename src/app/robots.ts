import type { MetadataRoute } from "next";
import { appUrl } from "@/server/payments/config";

/** Search engines may index the shop, never the admin, account, checkout or API. */
export default function robots(): MetadataRoute.Robots {
  const base = appUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/account", "/checkout", "/cart", "/order/", "/signin", "/wishlist", "/track", "/maintenance"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
