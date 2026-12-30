import Link from "@/components/hover-link"
import type { Metadata } from "next"
import { CreatorCredit } from "@/components/creator-credit"
import { ThemeToggle } from "@/components/theme-toggle"
import { CHANGELOG, groupByDate, type ChangelogKind } from "@/lib/changelog"

export const metadata: Metadata = {
  title: "What's new",
  description: "New features and fixes in FinBoom, newest first.",
  alternates: { canonical: "/changelog" },
}

const KIND_LABEL: Record<ChangelogKind, string> = {
  new: "New",
  improved: "Improved",
  fixed: "Fixed",
}

export default function ChangelogPage() {
  const groups = groupByDate(CHANGELOG)
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-ink-12 bg-surface">
        <div className="mx-auto flex h-14 max-w-[720px] items-center justify-between px-4">
          <Link href="/" className="text-[22px] font-semibold tracking-tight text-ink">
            FinBoom
          </Link>
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link href="/blog" className="text-[15px] text-ink-64 hover:text-ink">
              Blog
            </Link>
            <Link href="/dashboard" className="text-[15px] text-ink-64 hover:text-ink">
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-4 py-12">
        <h1 className="text-4xl font-bold tracking-tight text-ink">What&apos;s new</h1>
        <p className="mt-3 text-[15px] text-ink-64">New features and fixes, newest first.</p>

        <div className="mt-10 divide-y divide-ink-12 border-y border-ink-12">
          {groups.map((g) => (
            <section key={g.date} className="grid gap-3 py-6 sm:grid-cols-[9rem_1fr]">
              <h2 className="label-mono !text-ink-64">
                <time dateTime={g.date}>
                  {new Date(`${g.date}T00:00:00Z`).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </time>
              </h2>
              <ul className="space-y-3">
                {g.entries.map((e) => (
                  <li key={e.text} className="flex gap-3 text-[15px] leading-relaxed text-ink">
                    <span className="label-mono w-[4.5rem] shrink-0 pt-[3px] !text-ink-64">
                      {KIND_LABEL[e.kind]}
                    </span>
                    <span>{e.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <CreatorCredit className="mt-10 text-sm text-ink-64" />
      </main>
    </div>
  )
}
