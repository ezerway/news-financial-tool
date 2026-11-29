import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ['*.ezerway.com'],
  serverExternalPackages: ['better-sqlite3', 'adm-zip', 'playwright'],
  outputFileTracingExcludes: {
    '*': [
      'storage/**',
      'storage/browser-profile/**',
      'storage/videos/**',
      'storage/screenshots/**',
    ],
  },
  experimental: {
    cpus: 2,
  },
  webpack: (config) => {
    config.watchOptions = {
      ...(config.watchOptions || {}),
      ignored: ['**/storage/**', '**/node_modules/**'],
    };
    return config;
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
