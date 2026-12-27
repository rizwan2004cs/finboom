import type { Metadata } from "next"
import { LegalLayout } from "@/components/legal-layout"
import { CREATOR } from "@/lib/site"

export const metadata: Metadata = {
  title: "Terms of service",
  description: "The simple terms for using FinBoom.",
  alternates: { canonical: "/terms" },
}

export default function TermsPage() {
  return (
    <LegalLayout title="Terms of service" updated="28 December 2026">
      <p>
        By using FinBoom you agree to these terms. FinBoom is a free personal project by {CREATOR.name}.
      </p>

      <h2>What FinBoom is</h2>
      <p>
        A tool to record and view your own finances. It does not hold or move money, and it is not connected to
        your bank.
      </p>

      <h2>Not financial advice</h2>
      <p>
        FinBoom shows numbers you enter and simple calculations on them. Nothing in the app, the blog or the
        assistant is investment, tax or legal advice. Check important decisions with a qualified professional.
      </p>

      <h2>Your responsibilities</h2>
      <ul>
        <li>Keep your sign-in details to yourself and tell us if you think your account was accessed by someone else.</li>
        <li>Enter data you are entitled to enter.</li>
        <li>Do not misuse the service, attack it, or try to access other people&apos;s data.</li>
      </ul>

      <h2>Accuracy and availability</h2>
      <p>
        The service is provided as is, free of charge. Prices, rates and assistant answers can be wrong or out of
        date. It may change, be interrupted or be shut down, and there is no guarantee of uptime. Export or note
        down anything you cannot afford to lose.
      </p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, the developer is not liable for losses that arise from using FinBoom or
        relying on what it shows.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using FinBoom at any time and ask for your data to be deleted, as described in the{" "}
        <a href="/privacy" className="underline underline-offset-4">
          privacy policy
        </a>
        . Accounts that break these terms may be removed.
      </p>

      <h2>Contact</h2>
      <p>
        <a href={CREATOR.url} rel="author noopener" className="underline underline-offset-4">
          {CREATOR.url.replace("https://", "")}
        </a>
      </p>
    </LegalLayout>
  )
}
