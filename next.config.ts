import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // forbidden() for role checks (renders src/app/forbidden.tsx).
  experimental: { authInterrupts: true },
  partialPrefetching: true,
  // Units, leases and rent are managed on each property's page.
  async redirects() {
    return [
      { source: "/properties/:id/edit", destination: "/properties/:id", permanent: false },
      { source: "/units/:path*", destination: "/properties", permanent: false },
      { source: "/leases/:path*", destination: "/properties", permanent: false },
      { source: "/rent/:path*", destination: "/properties", permanent: false },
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
