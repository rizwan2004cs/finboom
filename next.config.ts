import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.31.162"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn.sanity.io" },
    ],
  },
  // The app now lives on finboom.mohammad-rizwan.com. Send the older addresses
  // there (permanently, so search engines move the ranking). /api is excluded:
  // Vercel crons, the mobile app and webhooks may still call the old hosts.
  async redirects() {
    return ["finboom-cyan.vercel.app", "finboom.mohammad-rizwan.tech"].map((host) => ({
      source: "/:path((?!api(?:/|$)).*)",
      has: [{ type: "host" as const, value: host }],
      destination: "https://finboom.mohammad-rizwan.com/:path",
      permanent: true,
    }));
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
