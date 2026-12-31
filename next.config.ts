import type { NextConfig } from "next";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs/config";
import { RETIRED_POSTS } from "./src/lib/blog/retired-posts";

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
  // Only this site may show itself in a frame, so another page cannot overlay
  // FinBoom and steal a press (for example on the desktop sign-in button).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
  async redirects() {
    const retiredPosts = Object.entries(RETIRED_POSTS).flatMap(([from, to]) =>
      ["/blog", "/dashboard/blog"].map((base) => ({
        source: `${base}/${from}`,
        destination: `${base}/${to}`,
        permanent: true,
      }))
    );
    const oldHosts = ["finboom-cyan.vercel.app", "finboom.mohammad-rizwan.tech"].map((host) => ({
      source: "/:path((?!api(?:/|$)).*)",
      has: [{ type: "host" as const, value: host }],
      destination: "https://finboom.mohammad-rizwan.com/:path",
      permanent: true,
    }));
    return [...oldHosts, ...retiredPosts];
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
};

// With the Sentry auth token (set on Vercel by the integration) the build uploads source maps, so stack traces
// point at the real source; without it (local, CI) the config is left exactly as it is.
export default process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(nextConfig, { org: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT, authToken: process.env.SENTRY_AUTH_TOKEN, silent: true, telemetry: false })
  : nextConfig;
