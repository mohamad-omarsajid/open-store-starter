"use client";

import demo from "./demo-images.json";

/**
 * Global next/image loader.
 * - Demo photos (Unsplash) that were downloaded by tools/fetch-demo-images.mjs
 *   are served from /demo on our own server: no third-party round trip.
 * - Other Unsplash photos are resized by Unsplash's CDN (WebP, not AVIF:
 *   AVIF decodes several times slower and made big photos hitch).
 * - Anything else (uploads, other URLs) is served as-is.
 */
const local = demo as Record<string, number[]>;

export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  if (src.startsWith("https://images.unsplash.com/")) {
    const id = src.match(/photo-(\d+-[0-9a-f]+)/)?.[1];
    const sizes = id ? local[id] : undefined;
    if (sizes?.length) {
      const w = sizes.find((s) => s >= width) ?? sizes[sizes.length - 1];
      return `/demo/${id}-${w}.webp?w=${width}`; // ?w= only tells next/image which size was asked for
    }
    return `${src.split("?")[0]}?w=${width}&q=${quality ?? 60}&fm=webp&fit=crop`;
  }
  return src;
}
