"use client";

import { useState } from "react";
import { t } from "@/config/strings";
import { useStore } from "./store-provider";

export function WishlistButton({
  productId,
  productName,
  className = "",
  size = "md",
}: {
  productId: string;
  productName: string;
  className?: string;
  size?: "md" | "lg";
}) {
  const { wishlist, toggleWish, ready } = useStore();
  const [pop, setPop] = useState(0);
  const on = ready && wishlist.includes(productId);
  const dim = size === "lg" ? "h-12 w-12" : "h-10 w-10";
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? t.product.wishlistRemove : t.product.wishlistAdd}: ${productName}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (toggleWish(productId)) setPop((n) => n + 1);
      }}
      className={`grid ${dim} place-items-center text-ink transition-opacity hover:opacity-60 ${className}`}
    >
      <svg
        key={pop}
        viewBox="0 0 24 24"
        className={`h-5 w-5 ${pop ? "animate-heart" : ""}`}
        aria-hidden
      >
        <path
          d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.6 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"
          fill={on ? "var(--color-alert)" : "none"}
          stroke={on ? "var(--color-alert)" : "currentColor"}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
