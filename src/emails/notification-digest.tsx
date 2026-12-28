import { Button, Link, Section, Text } from "@react-email/components"
import { EmailLayout } from "./components/email-layout"
import { absoluteUrl, brand, button, notificationLabel, row, text } from "./theme"

export interface DigestItem {
  type: string
  title: string
  body: string
  url: string
}

interface NotificationDigestEmailProps {
  firstName?: string | null
  items: DigestItem[]
  /** One-click unsubscribe URL for the reminders channel. */
  unsubscribeUrl?: string
}

/** One email listing a user's new reminders as ruled rows, each linking to its page. */
export function NotificationDigestEmail({ firstName, items, unsubscribeUrl }: NotificationDigestEmailProps) {
  const count = items.length
  const summary = count === 1 ? "1 reminder" : `${count} reminders`

  return (
    <EmailLayout
      preview={items.map((i) => i.title).join(", ")}
      reason="You get this email when a payment, SIP, budget or goal needs a look."
      unsubscribeUrl={unsubscribeUrl}
    >
      <Text style={{ ...text.title, marginBottom: 24 }} className="fb-ink">
        {firstName ? `${firstName}, you have ${summary}` : `You have ${summary}`}
      </Text>

      {items.map((item, idx) => {
        const { label, alert } = notificationLabel(item.type)
        return (
          <Section key={`${item.type}-${idx}`} style={row} className="fb-rule">
            <Text style={{ ...text.label, ...(alert ? { color: brand.loss } : null) }} className={alert ? "fb-loss" : "fb-muted"}>
              {label}
            </Text>
            <Text style={{ ...text.rowTitle, marginTop: 6 }}>
              <Link href={absoluteUrl(item.url)} style={{ color: brand.ink, textDecoration: "none" }} className="fb-ink">
                {item.title}
              </Link>
            </Text>
            <Text style={text.rowBody} className="fb-sub">{item.body}</Text>
          </Section>
        )
      })}

      <Button href={absoluteUrl("/dashboard")} style={{ ...button, marginTop: 12 }} className="fb-button">Open FinBoom</Button>
    </EmailLayout>
  )
}

export default NotificationDigestEmail

// Sample data for the `react-email` preview server (npm run email:dev).
NotificationDigestEmail.PreviewProps = {
  firstName: "Rizwan",
  unsubscribeUrl: "https://finboom-cyan.vercel.app/dashboard/settings",
  items: [
    {
      type: "overdue_payment",
      title: "Credit card payment overdue",
      body: "Your HDFC card payment of ₹12,400 was due 2 days ago.",
      url: "/dashboard",
    },
    {
      type: "sip_reminder",
      title: "SIP debit tomorrow",
      body: "Your ₹5,000 Nifty 50 Index SIP debits on the 15th.",
      url: "/dashboard",
    },
    {
      type: "goal_milestone",
      title: "Emergency fund: 75% there",
      body: "₹3.0L of your ₹4.0L goal.",
      url: "/dashboard",
    },
  ],
} satisfies NotificationDigestEmailProps
