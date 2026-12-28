import { Button, Section, Text } from "@react-email/components"
import { EmailLayout } from "./components/email-layout"
import { absoluteUrl, button, row, text } from "./theme"

interface WelcomeEmailProps {
  firstName?: string | null
}

const STEPS = [
  { title: "Add what you own and owe", body: "Stocks, funds, FDs, gold, property, loans. Type them in, or import an Excel or CSV file from Zerodha or Groww." },
  { title: "Add your SIPs and dues", body: "FinBoom reminds you before they hit." },
  { title: "Set one goal", body: "An emergency fund is a good first one. You’ll see how far along you are." },
]

/** First email a new user gets, right after sign-up. */
export function WelcomeEmail({ firstName }: WelcomeEmailProps) {
  return (
    <EmailLayout
      preview="Add what you own and owe, and see your real net worth."
      reason="You get this email once, because you signed up for FinBoom."
    >
      <Text style={text.title} className="fb-ink">{firstName ? `Welcome, ${firstName}` : "Welcome to FinBoom"}</Text>
      <Text style={{ ...text.body, marginBottom: 24 }} className="fb-sub">
        FinBoom adds up everything you own and owe into one number: your net worth. Here’s how to get to yours.
      </Text>

      {STEPS.map((s) => (
        <Section key={s.title} style={row} className="fb-rule">
          <Text style={text.rowTitle} className="fb-ink">{s.title}</Text>
          <Text style={text.rowBody} className="fb-sub">{s.body}</Text>
        </Section>
      ))}

      <Button href={absoluteUrl("/dashboard")} style={{ ...button, marginTop: 12 }} className="fb-button">Set up your dashboard</Button>
    </EmailLayout>
  )
}

export default WelcomeEmail

// Sample data for the `react-email` preview server (npm run email:dev).
WelcomeEmail.PreviewProps = { firstName: "Rizwan" } satisfies WelcomeEmailProps
