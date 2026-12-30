import Link from "@/components/hover-link"
import { CreatorCredit } from "@/components/creator-credit"
import { ThemeToggle } from "@/components/theme-toggle"

/** Shared shell for the plain-text legal pages (privacy, terms). */
export function LegalLayout({
  title,
  updated,
  children,
}: {
  title: string
  updated: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-ink-12 bg-surface">
        <div className="mx-auto flex h-14 max-w-[720px] items-center justify-between px-4">
          <Link href="/" className="text-[22px] font-semibold tracking-tight text-ink">
            FinBoom
          </Link>
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link href="/dashboard" className="text-[15px] text-ink-64 hover:text-ink">
              Dashboard
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[720px] px-4 py-12">
        <h1 className="text-4xl font-bold tracking-tight text-ink">{title}</h1>
        <p className="label-mono mt-3 !text-ink-64">Last updated {updated}</p>
        <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-ink [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {children}
        </div>
        <CreatorCredit className="mt-12 text-sm text-ink-64" />
      </main>
    </div>
  )
}
