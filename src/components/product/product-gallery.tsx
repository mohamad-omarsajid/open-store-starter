"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { ProductArtSpec } from "@/data/types";
import { ProductArt } from "@/components/product-art";

/**
 * Product photos. A product has one photo, so the two extra tiles are crops
 * of it (an upper and a lower detail). Phones: a swipe strip with snap and
 * dots. Desktop: the main photo full width, the two details side by side.
 */
export function ProductGallery({ art, brand, name }: { art: ProductArtSpec; brand: string; name: string }) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  if (!art.photo) {
    return (
      <div className="-mx-4 grid aspect-[3/4] place-items-center sm:mx-0" style={{ background: art.panel }}>
        <ProductArt art={art} brand={brand} title={name} className="h-[78%] w-[78%]" />
      </div>
    );
  }

  const tiles = [
    { key: "main", position: "50% 50%", zoom: undefined },
    { key: "top", position: "50% 22%", zoom: "50% 22%" },
    { key: "low", position: "50% 78%", zoom: "50% 78%" },
  ];

  const onScroll = () => {
    const el = strip.current;
    if (!el || !el.clientWidth) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  const go = (i: number) => {
    const el = strip.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="-mx-4 sm:mx-0">
      <div
        ref={strip}
        onScroll={onScroll}
        className="rail flex snap-x snap-mandatory overflow-x-auto lg:grid lg:grid-cols-2 lg:gap-2 lg:overflow-visible"
        aria-label={`Photos of ${name}`}
        role="group"
      >
        {tiles.map((tile, i) => (
          <div
            key={tile.key}
            className={`relative aspect-[3/4] w-full shrink-0 snap-start overflow-hidden ${i === 0 ? "lg:col-span-2" : ""}`}
            style={{ background: art.panel }}
          >
            <Image
              src={art.photo!}
              alt={i === 0 ? (art.photoAlt ?? name) : ""}
              fill
              priority={i === 0}
              // One size for every tile: they all show the same photo, so it downloads once (zoomed tiles need the detail anyway).
              sizes="(max-width: 1024px) 100vw, 800px"
              className="object-cover"
              style={{
                objectPosition: tile.position,
                transform: tile.zoom ? "scale(1.7)" : undefined,
                transformOrigin: tile.zoom,
              }}
            />
          </div>
        ))}
      </div>

      <div className="mt-3 flex justify-center gap-1 lg:hidden">
        {tiles.map((tile, i) => (
          <button
            key={tile.key}
            type="button"
            onClick={() => go(i)}
            aria-label={`Show photo ${i + 1} of ${tiles.length}`}
            aria-current={index === i ? "true" : undefined}
            className="grid h-6 w-6 place-items-center"
          >
            <span className={`block h-1.5 w-1.5 rounded-full transition-colors ${index === i ? "bg-ink" : "bg-ink/25"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
