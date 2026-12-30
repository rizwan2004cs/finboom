// Single source of truth for the public base URL. Set NEXT_PUBLIC_SITE_URL
// in the environment (e.g. https://finboom.app) to override the default.
// Used by metadataBase, the sitemap, robots, the RSS feed, and JSON-LD so
// canonical/OG/structured-data URLs never drift apart.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://finboom-cyan.vercel.app"
).replace(/\/$/, "")

export const SITE_NAME = "FinBoom"

export function absoluteUrl(path = ""): string {
  if (!path) return SITE_URL
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`
}

// The person behind FinBoom. Credited in the footer and structured data, and
// linked to the portfolio so search engines and AI answers connect the two.
export const CREATOR = {
  name: "Mohammad Rizwan",
  url: "https://mohammad-rizwan.com",
  sameAs: [
    "https://github.com/rizwan2004cs",
    "https://www.linkedin.com/in/rizwan2004cs",
  ],
} as const

/** The Android app. "latest" always serves the newest release's FinBoom.apk, so this never needs editing. */
export const APP_REPO = "https://github.com/rizwan2004cs/Finboom-Mobile-app"
export const APP_DOWNLOAD_URL = `${APP_REPO}/releases/latest/download/FinBoom.apk`

/** The desktop app (desktop/ in this repo). Published by the "Desktop app" workflow on a desktop-v* tag. */
export const DESKTOP_RELEASE_URL = "https://github.com/rizwan2004cs/finboom/releases/latest"
export const DESKTOP_DOWNLOADS = [
  { label: "Windows", file: "FinBoom-Setup.exe" },
  { label: "Mac (Apple chip)", file: "FinBoom-mac-arm64.dmg" },
  { label: "Mac (Intel)", file: "FinBoom-mac-x64.dmg" },
  { label: "Linux", file: "FinBoom-linux.AppImage" },
  { label: "Ubuntu / Debian", file: "FinBoom-linux.deb" },
].map(({ label, file }) => ({ label, url: `${DESKTOP_RELEASE_URL}/download/${file}` }))
