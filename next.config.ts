import type { NextConfig } from "next";

// cacheComponents is intentionally OFF: nearly every page reads the Supabase session
// (cookies), so routes are request-time by nature. Classic dynamic rendering keeps
// auth guards in layouts simple and avoids Suspense boundaries around every session read.
const nextConfig: NextConfig = {
  poweredByHeader: false,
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
