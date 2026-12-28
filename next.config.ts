import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain static files: no server, so the whole app can be cached for offline use.
  // Cache Components and Partial Prefetching do not support static export.
  output: "export",
  experimental: {
    agentFeedback: true,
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
