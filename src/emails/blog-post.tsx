import { Button, Text } from "@react-email/components"
import { EmailLayout } from "./components/email-layout"
import { absoluteUrl, button, text } from "./theme"

interface BlogPostEmailProps {
  title: string
  excerpt: string
  url: string
  /** One-click unsubscribe URL for the blog channel. */
  unsubscribeUrl?: string
}

/** Announces a newly published blog post. */
export function BlogPostEmail({ title, excerpt, url, unsubscribeUrl }: BlogPostEmailProps) {
  return (
    <EmailLayout
      preview={excerpt || title}
      reason="You get an email when FinBoom publishes a new article."
      unsubscribeUrl={unsubscribeUrl}
    >
      <Text style={text.title} className="fb-ink">{title}</Text>
      {excerpt ? <Text style={text.body} className="fb-sub">{excerpt}</Text> : null}
      <Button href={absoluteUrl(url)} style={button} className="fb-button">Read the article</Button>
    </EmailLayout>
  )
}

export default BlogPostEmail

// Sample data for the `react-email` preview server (npm run email:dev).
BlogPostEmail.PreviewProps = {
  title: "The 50/30/20 rule, adapted for Indian salaries",
  excerpt:
    "A practical framework for splitting your take-home pay into needs, wants and wealth, with rupee examples and a simple way to automate it.",
  url: "/blog/50-30-20-rule-india",
  unsubscribeUrl: "https://finboom-cyan.vercel.app/dashboard/settings",
} satisfies BlogPostEmailProps
