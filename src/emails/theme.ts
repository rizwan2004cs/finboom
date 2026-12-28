/**
 * Shared brand + styles for transactional emails, following DESIGN.md: flat
 * paper, one slate ink, hairline rules, mono numerals, no emoji or badges.
 */

export const APP_NAME = "FinBoom"
export const APP_TAGLINE = "Know your true wealth"

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://finboom-cyan.vercel.app"

/**
 * DESIGN.md tokens as solid hex: Outlook and some Gmail views drop rgba().
 * `sub` is --ink-64 and `muted` is --ink-44, each composited on white.
 */
export const brand = {
  paper: "#fbfcfd",
  ink: "#1e2a36",
  sub: "#505962",
  muted: "#666e76",
  hairline: "#dfe1e3",
  gain: "#1e7a4d",
  loss: "#b3243b",
} as const

/** Geist where it is installed, then the system face. Emails can't rely on web fonts. */
export const SANS = "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
export const MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

/** Text styles every template shares. */
export const text = {
  title: { fontFamily: SANS, fontSize: 24, fontWeight: 600, lineHeight: "31px", letterSpacing: "-0.02em", color: brand.ink, margin: 0 },
  body: { fontFamily: SANS, fontSize: 16, lineHeight: "26px", color: brand.sub, margin: "12px 0 0" },
  rowTitle: { fontFamily: SANS, fontSize: 15, fontWeight: 600, lineHeight: "22px", color: brand.ink, margin: 0 },
  rowBody: { fontFamily: SANS, fontSize: 15, lineHeight: "23px", color: brand.sub, margin: "2px 0 0" },
  label: { fontFamily: MONO, fontSize: 11, lineHeight: "16px", letterSpacing: "0.08em", textTransform: "uppercase", color: brand.muted, margin: 0 },
  figure: { fontFamily: MONO, fontSize: 15, lineHeight: "22px", fontVariantNumeric: "tabular-nums", color: brand.ink, margin: 0 },
} satisfies Record<string, React.CSSProperties>

export const button: React.CSSProperties = {
  display: "inline-block",
  marginTop: 28,
  padding: "12px 20px",
  borderRadius: 8,
  backgroundColor: brand.ink,
  color: "#ffffff",
  fontFamily: SANS,
  fontSize: 15,
  fontWeight: 600,
  lineHeight: "20px",
  textDecoration: "none",
}

/** A ruled row: hairline above, no box. */
export const row: React.CSSProperties = { borderTop: `1px solid ${brand.hairline}`, padding: "16px 0" }

/** Notification `type` → the label above it. Only real problems use the loss colour. */
const LABELS: Record<string, { label: string; alert?: true }> = {
  sip_reminder: { label: "SIP" },
  overdue_payment: { label: "Overdue", alert: true },
  due_approaching: { label: "Payment due" },
  goal_milestone: { label: "Goal" },
  large_transaction: { label: "Large transaction" },
  budget_exceeded: { label: "Over budget", alert: true },
}

export function notificationLabel(type: string): { label: string; alert?: true } {
  return LABELS[type] ?? { label: "Update" }
}

/** Absolute URL helper so CTAs always point at the deployed app. */
export function absoluteUrl(path: string): string {
  if (path.startsWith("http")) return path
  return `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`
}

/**
 * One-click unsubscribe URL for a given channel. Falls back to the settings page
 * when no token is available (e.g. before the preferences table is migrated).
 */
export function unsubscribeUrl(token: string | null, channel: string): string {
  if (!token) return absoluteUrl("/dashboard/settings")
  return absoluteUrl(`/api/email/unsubscribe?token=${encodeURIComponent(token)}&c=${channel}`)
}
