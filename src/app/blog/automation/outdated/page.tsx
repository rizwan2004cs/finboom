import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "@/components/hover-link"
import { requireEditorRole } from "@/lib/blog/admin-auth"
import { PUBLISHED_ARTICLES_QUERY, scanArticles, type PublishedArticle } from "@/lib/blog/article-scan"
import { sanityClient } from "@/lib/sanity"
import { ArticleCorrections } from "./article-corrections"

export const metadata: Metadata = { title: "Outdated articles", robots: { index: false, follow: false } }

export default async function OutdatedArticlesPage() {
  if (await requireEditorRole()) redirect("/blog")

  const { scanned, outdated } = scanArticles(await sanityClient.fetch<PublishedArticle[]>(PUBLISHED_ARTICLES_QUERY))

  return (
    <main className="min-h-screen bg-paper">
      <div className="mx-auto w-full max-w-[720px] px-6 py-12">
        <Link href="/blog/automation" className="text-sm font-medium text-accent hover:opacity-80">
          ← Blog automation
        </Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight text-ink">Outdated articles</h1>
        <p className="mt-2 max-w-[60ch] text-[15px] text-ink-64">
          {outdated.length} of {scanned} published articles state a known old rule. Articles not listed can still be wrong.
        </p>
        <ul className="mt-8 divide-y divide-ink-12 border-y border-ink-12">
          {outdated.map((article) => (
            <li key={article.slug} className="py-5">
              <ArticleCorrections slug={article.slug} title={article.title} />
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
