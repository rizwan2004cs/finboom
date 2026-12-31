import type { Post } from "@/components/blog/post-content"
import { getArticleSources } from "@/lib/blog/article-sources"
import type { PublishedArticle } from "@/lib/blog/article-scan"

export const formatArticleDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Kolkata" })

export function ArticleSources({ post }: { post: Post }) {
  const sources = getArticleSources({ ...post, slug: post.slug.current, body: post.body as PublishedArticle["body"] })
  if (sources.length === 0) return null

  // The oldest check, so the date never claims more than it should.
  const checkedOn = sources.map((source) => source.checkedOn).sort()[0]
  return (
    <section aria-labelledby="sources" className="mt-12 border-t border-ink-12 pt-6">
      <h2 id="sources" className="text-lg font-bold text-ink">Sources</h2>
      <p className="mt-1 text-sm text-ink-64">
        Main rules checked {formatArticleDate(checkedOn)}. Confirm with a tax adviser before you act.
      </p>
      <ul className="mt-3">
        {sources.map((source) => (
          <li key={source.label}>
            <a
              href={source.url}
              target="_blank"
              rel="noopener"
              className="flex min-h-11 flex-wrap items-center gap-x-2 py-2 text-[15px] text-ink underline decoration-ink-12 underline-offset-4 transition-colors hover:text-accent"
            >
              {source.label}
              <span className="text-sm text-ink-64">{source.site}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
