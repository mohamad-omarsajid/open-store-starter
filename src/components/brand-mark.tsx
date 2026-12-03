import type { SiteConfig } from "@/config/site";

type Brand = Pick<SiteConfig["brand"], "name" | "logoUrl" | "logoMode" | "logoHeight">;

/**
 * The store's mark as set in Brand: the name as text, the logo image, or the
 * logo with the name beside it. Without an image it always falls back to the name.
 */
export function BrandMark({ brand, textClass = "" }: { brand: Brand; textClass?: string }) {
  const img = brand.logoUrl && brand.logoMode !== "text" ? brand.logoUrl : null;
  const name = <span className={textClass}>{brand.name || "Store name"}</span>;
  if (!img) return name;
  const logo = (
    // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded logo of unknown size/format
    <img src={img} alt={brand.logoMode === "both" ? "" : brand.name} style={{ height: brand.logoHeight }} className="block w-auto max-w-[180px] shrink-0 object-contain" />
  );
  if (brand.logoMode === "image") return logo;
  return (
    <span className="flex items-center gap-2.5">
      {logo}
      {name}
    </span>
  );
}
