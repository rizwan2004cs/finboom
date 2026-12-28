import { Button, Section, Text } from "@react-email/components"
import { EmailLayout } from "./components/email-layout"
import { absoluteUrl, brand, button, row, text } from "./theme"

export interface NetWorthChange {
  direction: "up" | "down" | "flat"
  amountLabel: string
  pctLabel: string
}

export interface WeeklyReportData {
  firstName?: string | null
  /** Drives the headline copy ("week" → weekly, "month" → monthly). */
  period: "week" | "month"
  netWorthLabel: string
  assetsLabel: string
  liabilitiesLabel: string
  change: NetWorthChange | null
  /** Optional top holdings to show a quick breakdown. */
  topMovers?: { label: string; valueLabel: string }[]
  /** Per-profile net worth; the hero number is their sum. Listed (and the hero
   *  labelled "across N profiles") only when there is more than one. */
  profiles?: { name: string; netWorthLabel: string }[]
  unsubscribeUrl?: string
}

// Gain and loss always carry an arrow too, never colour alone.
const CHANGE = {
  up: { color: brand.gain, arrow: "↑", hook: "fb-gain" },
  down: { color: brand.loss, arrow: "↓", hook: "fb-loss" },
  flat: { color: brand.sub, arrow: "→", hook: "fb-sub" },
} as const

/** Label on the left, figure on the right, hairline above: a ledger line. */
function Ledger({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <table cellPadding={0} cellSpacing={0} role="presentation" style={{ width: "100%", borderCollapse: "collapse" }}>
      <tbody>
        {rows.map((r, idx) => (
          <tr key={idx}>
            <td style={{ ...row, padding: "10px 12px 10px 0" }} className="fb-rule">
              <Text style={{ ...text.rowBody, margin: 0 }} className="fb-sub">{r.label}</Text>
            </td>
            <td style={{ ...row, padding: "10px 0", textAlign: "right", whiteSpace: "nowrap" }} className="fb-rule">
              <Text style={text.figure} className="fb-ink">{r.value}</Text>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * Periodic net-worth report. The same template powers the weekly digest and the
 * monthly report; only the `period` copy differs.
 */
export function WeeklyReportEmail({
  firstName,
  period,
  netWorthLabel,
  assetsLabel,
  liabilitiesLabel,
  change,
  topMovers,
  profiles,
  unsubscribeUrl,
}: WeeklyReportData) {
  const c = change ? CHANGE[change.direction] : null
  const multiProfile = !!profiles && profiles.length > 1

  return (
    <EmailLayout
      preview={change ? `${change.amountLabel} (${change.pctLabel}) this ${period}` : `Your net worth is ${netWorthLabel}`}
      reason={`You get this net worth summary every ${period}.`}
      unsubscribeUrl={unsubscribeUrl}
    >
      <Text style={text.rowBody} className="fb-sub">
        {firstName ? `${firstName}, your ` : "Your "}net worth this {period}
        {multiProfile ? `, across ${profiles.length} profiles` : ""}
      </Text>
      <Text style={hero} className="fb-ink">{netWorthLabel}</Text>
      {c && change ? (
        <Text style={{ ...text.figure, color: c.color }} className={c.hook}>
          {c.arrow} {change.amountLabel} ({change.pctLabel})
        </Text>
      ) : (
        <Text style={text.rowBody} className="fb-sub">This is your first summary. The next one will show what changed.</Text>
      )}

      <Section style={{ marginTop: 28 }}>
        <Ledger rows={[{ label: "Assets", value: assetsLabel }, { label: "Liabilities", value: liabilitiesLabel }]} />
      </Section>

      {multiProfile ? (
        <Section style={{ marginTop: 28 }}>
          <Text style={heading} className="fb-ink">By profile</Text>
          <Ledger rows={profiles.map((p) => ({ label: p.name, value: p.netWorthLabel }))} />
        </Section>
      ) : null}

      {topMovers && topMovers.length > 0 ? (
        <Section style={{ marginTop: 28 }}>
          <Text style={heading} className="fb-ink">Top holdings</Text>
          <Ledger rows={topMovers.map((m) => ({ label: m.label, value: m.valueLabel }))} />
        </Section>
      ) : null}

      <Button href={absoluteUrl("/dashboard")} style={button} className="fb-button">See the full breakdown</Button>
    </EmailLayout>
  )
}

export default WeeklyReportEmail

// Sample data for the `react-email` preview server (npm run email:dev).
WeeklyReportEmail.PreviewProps = {
  firstName: "Rizwan",
  period: "week",
  netWorthLabel: "₹24,80,000",
  assetsLabel: "₹31,20,000",
  liabilitiesLabel: "₹6,40,000",
  change: { direction: "up", amountLabel: "₹62,000", pctLabel: "+2.6%" },
  topMovers: [
    { label: "Nifty 50 Index Fund", valueLabel: "₹8,40,000" },
    { label: "Apartment (Pune)", valueLabel: "₹18,00,000" },
    { label: "Emergency Fund (FD)", valueLabel: "₹4,00,000" },
  ],
  profiles: [
    { name: "Personal", netWorthLabel: "₹18,20,000" },
    { name: "Spouse", netWorthLabel: "₹6,60,000" },
  ],
  unsubscribeUrl: "https://finboom-cyan.vercel.app/dashboard/settings",
} satisfies WeeklyReportData

const hero: React.CSSProperties = { ...text.figure, fontSize: 36, fontWeight: 600, lineHeight: "44px", letterSpacing: "-0.03em", margin: "4px 0 6px" }
const heading: React.CSSProperties = { ...text.rowTitle, marginBottom: 8 }
