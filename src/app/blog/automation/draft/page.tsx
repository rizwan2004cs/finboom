import type { Metadata } from "next"
import Image from "next/image"
import { redirect } from "next/navigation"
import { PostBody, countBodyWords } from "@/components/blog/post-content"
import Link from "@/components/hover-link"
import { requireEditorRole } from "@/lib/blog/admin-auth"
import { BLOG_CATEGORY_LABELS } from "@/lib/blog/categories"
import { checkDraft, getWaitingDraft } from "@/lib/blog/drafts"
import { groupIssues } from "@/lib/blog/fact-check"
import { urlFor } from "@/lib/sanity"
import { DraftActions } from "./draft-actions"

export const metadata: Metadata = { title: "Review draft", robots: { index: false, follow: false } }

export default async function DraftReviewPage() {
  if (await requireEditorRole()) redirect("/blog")

  const draft = await getWaitingDraft()
  if (!draft) redirect("/blog/automation")
  const issues = checkDraft(draft)

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-50 glass-elevated border-b border-ink-12">
        <div className="mx-auto max-w-[720px] px-6 py-3">
          <DraftActions id={draft._id} rev={draft._rev} blocked={issues.length > 0} />
        </div>
      </header>

      <article className="mx-auto w-full max-w-[720px] px-6 py-12">
        <Link href="/blog/automation" className="text-sm font-medium text-accent hover:opacity-80">
          ← Blog automation
        </Link>

        {issues.length > 0 && (
          <div role="alert" className="mt-6 rounded-xl border border-loss px-4 py-3 text-sm text-ink">
            <p className="font-semibold text-loss">This draft cannot be published yet.</p>
            <ul className="mt-2 space-y-2">
              {groupIssues(issues).map(({ message, sentences }) => (
                <li key={message}>
                  {message}
                  {sentences.map((sentence, index) => (
                    <span key={index} className="mt-1 block text-ink-64">{sentence}</span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-8 font-mono text-xs text-ink-64">
          {draft.category ? `${BLOG_CATEGORY_LABELS[draft.category] ?? draft.category} · ` : ""}
          {countBodyWords(draft.body)} words
        </p>
        <h1 className="mt-4 text-3xl md:text-4xl font-bold leading-tight tracking-tight text-ink">{draft.title}</h1>
        <p className="mt-5 max-w-[60ch] text-[20px] leading-[1.6] text-ink">{draft.excerpt}</p>
        {draft.mainImage && (
          <Image
            src={urlFor(draft.mainImage).width(1440).height(810).url()}
            alt=""
            width={1440}
            height={810}
            className="mt-8 w-full rounded-xl"
            priority
          />
        )}
        <PostBody body={draft.body} />
      </article>
    </div>
  )
}
