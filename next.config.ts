import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // forbidden() for role checks (renders src/app/forbidden.tsx).
  experimental: { authInterrupts: true },
  partialPrefetching: true,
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
