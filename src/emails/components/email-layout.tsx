import { Body, Container, Head, Html, Link, Preview, Section, Text } from "@react-email/components"
import { APP_NAME, SANS, absoluteUrl, brand } from "../theme"

interface EmailLayoutProps {
  preview: string
  /** Why this person got the email, in one plain sentence. */
  reason: string
  /** One-click unsubscribe URL for this email's channel (adds a footer link). */
  unsubscribeUrl?: string
  children: React.ReactNode
}

// Dark values are DESIGN.md's dark ramp, for clients that honour
// prefers-color-scheme. Inline styles win otherwise, so these target hook classes.
const DARK_CSS = `
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (prefers-color-scheme: dark) {
    /* React Email's <Body> repeats the background on an inner cell, so both need it. */
    .fb-body, .fb-body > table > tbody > tr > td { background-color: #0c0e11 !important; }
    .fb-ink { color: #e8edf2 !important; }
    .fb-sub { color: #b1b5ba !important; }
    .fb-muted { color: #8b8f93 !important; }
    .fb-rule { border-color: #323539 !important; }
    .fb-gain { color: #3dbe81 !important; }
    .fb-loss { color: #f2637e !important; }
    .fb-button { background-color: #e8edf2 !important; color: #0c0e11 !important; }
    .fb-button span { color: #0c0e11 !important; }
  }
`

/** The shell every email shares: the wordmark, the message, and a plain footer. */
export function EmailLayout({ preview, reason, unsubscribeUrl, children }: EmailLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        <style dangerouslySetInnerHTML={{ __html: DARK_CSS }} />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={body} className="fb-body">
        <Container style={column}>
          <Text style={wordmark}>
            <Link href={absoluteUrl("/")} style={wordmarkLink} className="fb-ink">{APP_NAME}</Link>
          </Text>
          <Section style={{ paddingTop: 32 }}>{children}</Section>
          <Section style={footer} className="fb-rule">
            <Text style={footerText} className="fb-muted">{reason}</Text>
            <Text style={footerText} className="fb-muted">
              <Link href={absoluteUrl("/dashboard/settings")} style={footerLink} className="fb-muted">Email settings</Link>
              {unsubscribeUrl ? (
                <>
                  {"\u00a0\u00a0\u00a0"}
                  <Link href={unsubscribeUrl} style={footerLink} className="fb-muted">Unsubscribe</Link>
                </>
              ) : null}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

const body: React.CSSProperties = { backgroundColor: brand.paper, margin: 0, padding: 0, fontFamily: SANS }
const column: React.CSSProperties = { width: "100%", maxWidth: 560, margin: "0 auto", padding: "36px 24px 40px" }
const wordmark: React.CSSProperties = { margin: 0, fontSize: 17, lineHeight: "24px" }
const wordmarkLink: React.CSSProperties = { fontFamily: SANS, fontWeight: 600, letterSpacing: "-0.3px", color: brand.ink, textDecoration: "none" }
const footer: React.CSSProperties = { marginTop: 40, borderTop: `1px solid ${brand.hairline}`, paddingTop: 16 }
const footerText: React.CSSProperties = { fontFamily: SANS, fontSize: 13, lineHeight: "20px", color: brand.muted, margin: "0 0 4px" }
const footerLink: React.CSSProperties = { color: brand.muted, textDecoration: "underline" }
