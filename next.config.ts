import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    // Extra in-between widths so phones (2-column grids at 2x) get ~420px photos
    // instead of jumping to 640px: about 40% fewer bytes per card.
    imageSizes: [32, 64, 96, 128, 200, 256, 320, 384, 420, 512],
    deviceSizes: [640, 750, 828, 1080, 1280, 1600, 1920],
  },
  // Demo photos never change (new ones get new file names): let browsers keep them.
  async headers() {
    return [{ source: "/demo/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
