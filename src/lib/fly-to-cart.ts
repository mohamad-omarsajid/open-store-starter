"use client";

/**
 * A few small dots arc from the button into the header cart, then the
 * cart bumps. Purely decorative: the cart is already updated before this runs.
 */
const colors = ["#0e1f1a", "#ff6b3d", "#14463a"];

function bump(target: Element) {
  target.classList.remove("cart-bump");
  void (target as HTMLElement).offsetWidth; // restart the animation
  target.classList.add("cart-bump");
}

export function flyToCart(from: Element | null) {
  const target = document.querySelector("[data-cart-icon]");
  if (!target || !from) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    bump(target);
    return;
  }
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const sx = a.left + a.width / 2;
  const sy = a.top + a.height / 2;
  const dx = b.left + b.width / 2 - sx;
  const dy = b.top + b.height / 2 - sy;
  const lift = Math.min(160, Math.max(80, Math.abs(dy) * 0.35));

  colors.forEach((color, i) => {
    const dot = document.createElement("div");
    dot.setAttribute("aria-hidden", "true");
    Object.assign(dot.style, {
      position: "fixed",
      left: `${sx - 7}px`,
      top: `${sy - 7}px`,
      width: "14px",
      height: "14px",
      borderRadius: "50%",
      background: color,
      boxShadow: "0 0 0 2px #fff",
      zIndex: "80",
      pointerEvents: "none",
    });
    document.body.append(dot);
    const jitter = (i - 1) * 14;
    const anim = dot.animate(
      [
        { transform: "translate(0, 0) scale(1)" },
        { transform: `translate(${dx * 0.45 + jitter}px, ${dy * 0.45 - lift}px) scale(1.15)`, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.35)` },
      ],
      { duration: 640, delay: i * 70, easing: "cubic-bezier(0.45, 0, 0.55, 1)", fill: "both" },
    );
    anim.onfinish = () => {
      dot.remove();
      if (i === colors.length - 1) bump(target);
    };
  });
}
