import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  trailingSlash: true,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/music/artists/*": ["./public/music/artist-pages.json", "./public/music/social.json"],
  },
  outputFileTracingExcludes: {
    "/*": ["./public/music/social/**/*", "./.music/**/*", "./test-results/**/*"],
  },
};

export default nextConfig;
