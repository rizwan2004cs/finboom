import { articleText, type PublishedArticle } from "./article-scan"
import { checkDraftFacts } from "./fact-check"
import { BLOG_FACTS, type BlogFact } from "./facts"

export type ArticleSource = { label: string; url: string; site: string; checkedOn: string }

// Fewer mentions than this is a passing reference, not something to cite.
const MIN_MENTIONS = 3
const MAX_SOURCES = 5

function countMentions(text: string, { mentions }: BlogFact): number {
  return text.match(new RegExp(mentions.source, `${mentions.flags.replace("g", "")}g`))?.length ?? 0
}

// Sources for the rules an article relies on, most discussed first. Empty when the
// article still states an old rule, because the sources would contradict it.
export function getArticleSources(
  article: PublishedArticle,
  { today = new Date(), facts = BLOG_FACTS }: { today?: Date; facts?: BlogFact[] } = {}
): ArticleSource[] {
  const text = articleText(article)
  if (checkDraftFacts(text, { today, facts: [] }).length > 0) return []

  const day = today.toISOString().slice(0, 10)
  return facts
    .filter((fact) => fact.confirmed && fact.checkAgainBy >= day)
    .map((fact) => ({ fact, mentions: countMentions(text, fact) }))
    .filter(({ mentions }) => mentions >= MIN_MENTIONS)
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, MAX_SOURCES)
    .map(({ fact }) => ({
      label: fact.label,
      url: fact.source,
      site: new URL(fact.source).hostname.replace(/^www\./, ""),
      checkedOn: fact.checkedOn,
    }))
}

// The update date, or null when the article has not changed since the day it went out.
export function getUpdatedDate(publishedAt: string, updatedAt?: string): string | null {
  if (!updatedAt) return null
  return Date.parse(updatedAt) - Date.parse(publishedAt) > 24 * 60 * 60 * 1000 ? updatedAt : null
}
