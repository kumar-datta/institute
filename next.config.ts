import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Subject teachers now look after the books and lessons.
  redirects: async () => [{ source: "/admin/content", destination: "/admin", permanent: false }],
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
