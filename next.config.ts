import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page sits behind the login and shows live data, so pages render on each request.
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
