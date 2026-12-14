import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // forbidden() for role checks (renders src/app/forbidden.tsx).
  experimental: { authInterrupts: true },
  partialPrefetching: true,
  // Property editing moved to the property's own page.
  async redirects() {
    return [{ source: "/properties/:id/edit", destination: "/properties/:id", permanent: false }];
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
