import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // forbidden() for role checks (renders src/app/forbidden.tsx).
  experimental: { authInterrupts: true },
  partialPrefetching: true,
  // Units and leases live on each property's page; this month's rent is on Tenants.
  async redirects() {
    return [
      { source: "/properties/:id/edit", destination: "/properties/:id", permanent: false },
      { source: "/units/:path*", destination: "/properties", permanent: false },
      { source: "/leases/:path*", destination: "/properties", permanent: false },
      { source: "/rent/:path*", destination: "/tenants", permanent: false },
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
