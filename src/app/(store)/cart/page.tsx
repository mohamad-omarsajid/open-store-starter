import type { Metadata } from "next";
import { t } from "@/config/strings";
import { CartView } from "@/components/cart-view";

export const metadata: Metadata = { title: "Cart" };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-10 sm:px-6">
      <h1 className="font-display text-[clamp(1.6rem,3vw,2.25rem)] font-semibold uppercase tracking-[0.02em]">{t.cart.title}</h1>
      <CartView />
    </div>
  );
}
