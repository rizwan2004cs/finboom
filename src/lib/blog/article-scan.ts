import { SITE_URL } from "@/lib/site"
import { checkDraftFacts, type FactIssue } from "./fact-check"
import { BLOG_FACTS, type BlogFact } from "./facts"

// Rechecks published articles against the facts sheet. It only reports: a person
// decides what to change.
type Span = { text?: string }
type BodyBlock = {
  _type: string
  children?: Span[]
  rows?: { cells?: Span[] }[]
  items?: string[]
  code?: string
}

export type PublishedArticle = {
  title: string
  slug: string
  excerpt?: string | null
  metaDescription?: string | null
  body?: BodyBlock[] | null
}

export type ArticleScan = {
  scanned: number
  outdated: { title: string; slug: string; issues: FactIssue[] }[]
  // Facts past their check date, once each with how many articles rely on them.
  expiredFacts: { id: string; checkAgainBy: string; articles: number }[]
}

export const PUBLISHED_ARTICLES_QUERY = `*[_type == "post" && !(_id in path("drafts.**"))] | order(title asc) {
  title, "slug": slug.current, excerpt, metaDescription, body
}`

const joinSpans = (spans: Span[] = [], separator = "") => spans.map((span) => span.text ?? "").join(separator)

function blockText(block: BodyBlock): string {
  if (block.children) return joinSpans(block.children)
  if (block.rows) return block.rows.map((row) => joinSpans(row.cells, " | ")).join("\n")
  if (block.items) return block.items.join("\n")
  return block.code ?? ""
}

export function articleText(article: PublishedArticle): string {
  return [article.title, article.excerpt, article.metaDescription, ...(article.body ?? []).map(blockText)]
    .filter(Boolean)
    .join("\n")
}

export function scanArticles(
  articles: PublishedArticle[],
  { today = new Date(), facts = BLOG_FACTS }: { today?: Date; facts?: BlogFact[] } = {}
): ArticleScan {
  const texts = articles.map(articleText)
  const day = today.toISOString().slice(0, 10)
  return {
    scanned: articles.length,
    outdated: articles
      .map(({ title, slug }, i) => ({ title, slug, issues: checkDraftFacts(texts[i], { today, facts: [] }) }))
      .filter((article) => article.issues.length > 0),
    expiredFacts: facts
      .filter((fact) => fact.checkAgainBy < day)
      .map(({ id, checkAgainBy, mentions }) => ({
        id,
        checkAgainBy,
        articles: texts.filter((text) => mentions.test(text)).length,
      })),
  }
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`

// Each current rule once, followed by every sentence that contradicts it.
function describeArticleIssues(issues: FactIssue[]): string[] {
  return [...new Set(issues.map((issue) => issue.message))].flatMap((message) => [
    `- ${message}`,
    ...issues.filter((issue) => issue.message === message && issue.sentence).map((issue) => `  Now says: ${issue.sentence}`),
  ])
}

// Null when there is nothing to act on, so a clean week sends no email.
export function describeScan(scan: ArticleScan): { subject: string; body: string } | null {
  const { outdated, expiredFacts, scanned } = scan
  if (outdated.length === 0 && expiredFacts.length === 0) return null

  const sections = [`Checked ${count(scanned, "published article")}. Nothing was changed.`]
  if (outdated.length > 0) {
    const list = outdated.map(({ title, slug, issues }) =>
      [
        title,
        `${SITE_URL}/blog/${slug}`,
        ...describeArticleIssues(issues),
      ].join("\n")
    )
    sections.push(`OUTDATED ARTICLES (${outdated.length})`, ...list)
  }
  if (expiredFacts.length > 0) {
    const list = expiredFacts.map(
      (fact) => `- ${fact.id}: due ${fact.checkAgainBy}, used by ${count(fact.articles, "article")}`
    )
    sections.push(
      `FACTS TO RECHECK (${expiredFacts.length})\nNew drafts on these topics are blocked until src/lib/blog/facts.ts is updated.\n${list.join("\n")}`
    )
  }
  sections.push("The scan finds known old rules only. An article it does not list can still be wrong.")

  const subject = [
    outdated.length > 0 && count(outdated.length, "outdated article"),
    expiredFacts.length > 0 && `${count(expiredFacts.length, "fact")} to recheck`,
  ].filter(Boolean).join(", ")
  return { subject: `FinBoom blog: ${subject}`, body: sections.join("\n\n") }
}
