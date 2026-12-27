import type { Metadata } from "next"
import { LegalLayout } from "@/components/legal-layout"
import { CREATOR } from "@/lib/site"

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What FinBoom stores about you, who processes it, and how to ask for it to be deleted.",
  alternates: { canonical: "/privacy" },
}

export default function PrivacyPage() {
  return (
    <LegalLayout title="Privacy policy" updated="28 December 2026">
      <p>
        FinBoom is a free personal-finance tracker built and run by an individual, {CREATOR.name}. This page
        explains what it stores about you and who helps process it. It is written in plain language on purpose.
      </p>

      <h2>What FinBoom stores</h2>
      <ul>
        <li>
          <strong>Your account:</strong> your name, email address and sign-in details, handled by our sign-in
          provider (Clerk). If you sign in with Google, we receive your name, email address and profile picture
          from Google, and nothing else.
        </li>
        <li>
          <strong>The finances you enter:</strong> accounts, balances, assets, liabilities, transactions,
          budgets, parties you lend to or borrow from, and net-worth snapshots. This is only what you type in or
          import. FinBoom does not connect to your bank and cannot move money.
        </li>
        <li>
          <strong>Settings and notifications:</strong> your preferences, email preferences, and a push
          notification subscription if you turn those on.
        </li>
      </ul>

      <h2>Who processes it</h2>
      <ul>
        <li>Clerk: sign-in and sessions.</li>
        <li>Supabase: the database where your data is stored.</li>
        <li>Vercel: hosting, plus cookieless page-view and performance measurement.</li>
        <li>Resend: sending email such as reminders, if you have email notifications on.</li>
        <li>
          AI providers (Google Gemini, Groq and OpenAI): when you use the in-app assistant, what you type, and
          the context needed to answer it, is sent to one of these to produce a reply.
        </li>
        <li>Sanity: stores the public blog posts. It holds no personal finance data.</li>
      </ul>

      <h2>What we do not do</h2>
      <ul>
        <li>We do not sell your data or use it for advertising.</li>
        <li>We do not share your finances with anyone beyond the processors listed above.</li>
        <li>We do not use third-party advertising or cross-site tracking cookies.</li>
      </ul>

      <h2>Sharing you choose</h2>
      <p>
        If you share access to your data with another person from within the app, that person can see what you
        shared until you remove them.
      </p>

      <h2>Keeping and deleting your data</h2>
      <p>
        Your data stays until you ask for it to be deleted. To have your account and its data removed, or to ask
        for a copy of it, contact the developer through{" "}
        <a href={CREATOR.url} rel="author noopener" className="underline underline-offset-4">
          {CREATOR.url.replace("https://", "")}
        </a>
        .
      </p>

      <h2>Security</h2>
      <p>
        Data is encrypted in transit and access is limited to your signed-in account. FinBoom is a personal
        project, so please do not treat it as a bank-grade vault, and do not enter card numbers, passwords or
        government ID numbers.
      </p>

      <h2>Changes</h2>
      <p>If this policy changes, the date at the top will change with it.</p>
    </LegalLayout>
  )
}
