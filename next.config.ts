import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ['*.ezerway.com'],
  serverExternalPackages: ['better-sqlite3', 'adm-zip', 'playwright'],
  outputFileTracingExcludes: {
    '*': ['storage/**'],
  },
  experimental: {
    cpus: 2,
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
