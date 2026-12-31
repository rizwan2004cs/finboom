import { sanityClient } from "@/lib/sanity"
import { articleText, type BodyBlock, type PublishedArticle } from "./article-scan"
import { mutate, SanityConflictError } from "./drafts"
import { checkDraftFacts } from "./fact-check"
import { acceptFix, suggestFixes } from "./judge"
import { parseInline } from "./markdown-to-portable-text"

// Fixes for published articles, one passage at a time: a paragraph, table row,
// key point or diagram line. An editor approves every change.
type StoredArticle = PublishedArticle & { _id: string; _rev: string; body: BodyBlock[] }
export type Passage = { id: string; text: string }
export type Suggestion = { id: string; before: string; after: string | null; reasons: string[] }
export type Change = { id: string; before: string; after: string }
export type Suggestions = { rev: string; suggestions: Suggestion[]; manual: string[] }

const FIELDS = ["excerpt", "metaDescription"] as const
const reasonsFor = (text: string) => [...new Set(checkDraftFacts(text, { facts: [] }).map((issue) => issue.message))]

const toMarkdown = (block: BodyBlock) =>
  (block.children ?? [])
    .map(({ text = "", marks = [] }) => (marks.includes("strong") ? `**${text}**` : marks.includes("code") ? `\`${text}\`` : text))
    .join("")

const toSpans = (markdown: string) => parseInline(markdown, () => crypto.randomUUID().slice(0, 12))

// Text whose styling would not survive being edited as markdown is left out.
function keepsFormatting(block: BodyBlock): boolean {
  const shape = (spans: { text?: string; marks?: string[] }[]) =>
    JSON.stringify(spans.filter((span) => span.text).map((span) => [span.text, span.marks ?? []]))
  return shape(block.children ?? []) === shape(toSpans(toMarkdown(block)) as { text?: string; marks?: string[] }[])
}

function blockPassages(block: BodyBlock): Passage[] {
  const key = block._key
  if (!key) return []
  if (block.children) return keepsFormatting(block) ? [{ id: `text:${key}`, text: toMarkdown(block) }] : []
  if (block.rows) {
    return block.rows.map((row, i) => ({ id: `row:${key}:${i}`, text: (row.cells ?? []).map((c) => c.text ?? "").join(" | ") }))
  }
  if (block.items) return block.items.map((text, i) => ({ id: `item:${key}:${i}`, text }))
  return (block.code ?? "").split("\n").map((text, i) => ({ id: `line:${key}:${i}`, text }))
}

export function passagesOf(article: PublishedArticle): Passage[] {
  return [
    ...FIELDS.map((field) => ({ id: `field:${field}`, text: article[field] ?? "" })),
    ...(article.body ?? []).flatMap(blockPassages),
  ]
}

// Indentation carries meaning in some diagrams.
const indentOf = (line: string) => line.slice(0, line.length - line.trimStart().length)

function replaceInBlock(block: BodyBlock, kind: string, index: number, text: string): BodyBlock {
  if (kind === "text") return { ...block, children: toSpans(text) as BodyBlock["children"] }
  if (kind === "item") return { ...block, items: block.items?.map((item, i) => (i === index ? text : item)) }
  if (kind === "line") {
    return { ...block, code: block.code?.split("\n").map((line, i) => (i === index ? indentOf(line) + text : line)).join("\n") }
  }
  const cells = text.split("|").map((cell) => cell.trim())
  return {
    ...block,
    rows: block.rows?.map((row, i) => (i === index ? { ...row, cells: row.cells?.map((c, j) => ({ ...c, text: cells[j] })) } : row)),
  }
}

// The Sanity fields to set, holding only the blocks that changed. Throws when a
// change does not match the article or is not safe to publish.
export function buildPatch(article: StoredArticle, changes: Change[]): Record<string, unknown> {
  const current = new Map(passagesOf(article).map(({ id, text }) => [id, text]))
  const set: Record<string, unknown> = {}
  const blocks = new Map<string, BodyBlock>()

  for (const { id, before, after } of changes) {
    if (current.get(id) !== before) throw new CorrectionError("The article has changed. Reload the page.")
    const text = acceptFix(before, after)
    if (!text) throw new CorrectionError(`This correction still states an old rule or changes the layout: "${after.slice(0, 120)}"`)

    const [kind, key, index] = id.split(":")
    if (kind === "field") {
      set[key] = text
      continue
    }
    const block = blocks.get(key) ?? article.body.find((candidate) => candidate._key === key)
    if (block) blocks.set(key, replaceInBlock(block, kind, Number(index), text))
  }
  for (const [key, block] of blocks) set[`body[_key==${JSON.stringify(key)}]`] = block
  return set
}

export class CorrectionError extends Error {}

async function getArticle(slug: string): Promise<StoredArticle> {
  const article = await sanityClient.fetch<StoredArticle | null>(
    `*[_type == "post" && slug.current == $slug && !(_id in path("drafts.**"))][0] {
      _id, _rev, title, "slug": slug.current, excerpt, metaDescription, body
    }`,
    { slug }
  )
  if (!article) throw new CorrectionError("This article no longer exists.")
  return article
}

export async function suggestCorrections(slug: string, suggest = suggestFixes): Promise<Suggestions> {
  const article = await getArticle(slug)
  const outdated = passagesOf(article)
    .map((passage) => ({ ...passage, reasons: reasonsFor(passage.text) }))
    .filter((passage) => passage.reasons.length > 0)
  const fixes = outdated.length
    ? await suggest(outdated.map(({ text, reasons }) => ({ text, reason: reasons.join(" ") })))
    : []

  // Problems no single passage shows, such as one that is about the whole article.
  const covered = new Set(outdated.flatMap((passage) => passage.reasons))
  return {
    rev: article._rev,
    suggestions: outdated.map(({ id, text, reasons }, i) => ({ id, before: text, after: fixes[i], reasons })),
    manual: reasonsFor(articleText(article)).filter((reason) => !covered.has(reason)),
  }
}

export async function applyCorrections(slug: string, rev: string, changes: Change[]): Promise<{ changed: number }> {
  if (changes.length === 0) throw new CorrectionError("Choose at least one correction.")
  const article = await getArticle(slug)
  if (article._rev !== rev) throw new CorrectionError("The article has changed. Reload the page.")
  try {
    await mutate([{ patch: { id: article._id, ifRevisionID: rev, set: buildPatch(article, changes) } }])
  } catch (err) {
    if (err instanceof SanityConflictError) throw new CorrectionError("The article has changed. Reload the page.")
    throw err
  }
  return { changed: changes.length }
}
