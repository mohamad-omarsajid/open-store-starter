import type { Metadata } from "next";
import { t } from "@/config/strings";
import { WishlistView } from "@/components/wishlist-view";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-10 sm:px-6">
      <h1 className="font-display text-[clamp(1.6rem,3vw,2.25rem)] font-semibold uppercase tracking-[0.02em]">{t.wishlist.title}</h1>
      <WishlistView />
    </div>
  );
}
