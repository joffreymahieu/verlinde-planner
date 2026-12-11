import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Geen ontwikkelbadge in beeld: die dekte tijdens tests knoppen af.
  devIndicators: false,
  partialPrefetching: true,
  // Oude adressen uit de eerste versie.
  async redirects() {
    return [
      { source: "/opruimen", destination: "/opvolging", permanent: false },
      { source: "/over", destination: "/", permanent: false },
    ];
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
