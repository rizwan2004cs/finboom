/** True inside the FinBoom desktop app, which adds this to its user agent. */
export const isDesktopApp = () => typeof navigator !== "undefined" && navigator.userAgent.includes("FinBoomDesktop/")

/** Where to go after signing in. Only the desktop hand-off may override the dashboard, so this can't redirect off-site. */
export function afterSignIn(search: string): string {
  const next = new URLSearchParams(search).get("next")
  return next?.startsWith("/desktop-auth?") ? next : "/dashboard"
}
