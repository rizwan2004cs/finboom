import { pingIndexNow } from "@/lib/indexnow"
import { sanityClient } from "@/lib/sanity"
import { articleText } from "./article-scan"
import { checkDraftFacts, type FactIssue } from "./fact-check"
import type { ReviewNote } from "./judge"
import { slugify } from "./markdown-to-portable-text"
import { broadcastBlogNotification, type NotificationResult } from "./notify"
import { markQueueTopicPosted, skipQueueTopic } from "./topic-queue"

// Generated articles wait here until an editor publishes or discards them.
// Sanity keeps ids under "drafts." private. `awaitingReview` separates these from
// other drafts, such as retired articles.
export type WaitingDraft = {
  _id: string
  _rev: string
  _type: "post"
  title: string
  slug: { _type: "slug"; current: string }
  excerpt: string
  category?: string
  metaDescription?: string
  mainImage?: { asset: { _ref: string } }
  body: Array<Record<string, unknown> & { _type: string }>
  awaitingReview: true
  queueTopicId?: string
  reviewNotes?: ReviewNote[]
  sentencesFixed?: number
}

export type Mutation = Record<string, unknown>

export type PublishResult =
  | { ok: true; title: string; slug: string; notification: NotificationResult }
  | { ok: false; error: string; issues?: FactIssue[] }

export class SanityConflictError extends Error {}

const WAITING = `_type == "post" && _id in path("drafts.**") && awaitingReview == true`

function editorToken(): string {
  const token = process.env.SANITY_EDITOR_TOKEN
  if (!token) throw new Error("SANITY_EDITOR_TOKEN is not configured.")
  return token
}

export async function mutate(mutations: Mutation[]): Promise<void> {
  const { projectId, dataset } = sanityClient.config()
  const response = await fetch(`https://${projectId}.api.sanity.io/v2024-01-01/data/mutate/${dataset}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${editorToken()}` },
    body: JSON.stringify({ mutations }),
  })
  if (response.ok) return
  const data = await response.json().catch(() => null)
  const message = data?.error?.description || "Sanity rejected the change."
  throw response.status === 409 ? new SanityConflictError(message) : new Error(message)
}

const privateClient = () => sanityClient.withConfig({ token: editorToken(), perspective: "raw" })

export function toUniqueSlug(title: string, existingSlugs: Set<string>) {
  const base = slugify(title) || `blog-${new Date().toISOString().slice(0, 10)}`
  if (!existingSlugs.has(base)) return base

  const dateSuffix = new Date().toISOString().slice(0, 10)
  const dated = `${base}-${dateSuffix}`
  if (!existingSlugs.has(dated)) return dated

  let counter = 2
  while (existingSlugs.has(`${dated}-${counter}`)) {
    counter += 1
  }
  return `${dated}-${counter}`
}

export async function getWaitingDraft(): Promise<WaitingDraft | null> {
  return privateClient().fetch(`*[${WAITING}] | order(_createdAt asc)[0]`)
}

export async function saveDraft(post: Record<string, unknown>): Promise<void> {
  await mutate([{ create: { ...post, _type: "post", _id: `drafts.${crypto.randomUUID()}`, awaitingReview: true } }])
}

export const checkDraft = (draft: WaitingDraft, today = new Date()): FactIssue[] =>
  checkDraftFacts(articleText({ ...draft, slug: draft.slug.current }), { today })

// Sanity sets the first four itself; the rest only matter while a draft waits.
const REVIEW_ONLY = new Set(["_id", "_rev", "_createdAt", "_updatedAt", "awaitingReview", "queueTopicId", "reviewNotes", "sentencesFixed"])

// One transaction. The revision check means only the version that was reviewed can
// go live, and a second click fails instead of publishing (and emailing) twice.
export function publishMutations(draft: WaitingDraft, slug: string, publishedAt: string): Mutation[] {
  const { _id, _rev } = draft
  const post = Object.fromEntries(Object.entries(draft).filter(([key]) => !REVIEW_ONLY.has(key)))
  return [
    { patch: { id: _id, ifRevisionID: _rev, set: { awaitingReview: false } } },
    { create: { ...post, _id: _id.replace(/^drafts\./, ""), slug: { _type: "slug", current: slug }, publishedAt } },
    { delete: { id: _id } },
  ]
}

const GONE = "This draft has changed or was already handled. Reload the page."

async function getReviewed(id: string, rev: string): Promise<WaitingDraft | null> {
  return privateClient().fetch(`*[${WAITING} && _id == $id && _rev == $rev][0]`, { id, rev })
}

export async function publishDraft(id: string, rev: string): Promise<PublishResult> {
  const draft = await getReviewed(id, rev)
  if (!draft) return { ok: false, error: GONE }

  // Rules can change, or pass their check date, while a draft waits.
  const issues = checkDraft(draft)
  if (issues.length > 0) return { ok: false, error: "The fact check found a problem, so this was not published.", issues }

  const slugs = await sanityClient.fetch<string[]>(`*[_type == "post"].slug.current`)
  const slug = toUniqueSlug(draft.title, new Set(slugs))
  try {
    await mutate(publishMutations(draft, slug, new Date().toISOString()))
  } catch (err) {
    if (err instanceof SanityConflictError) return { ok: false, error: GONE }
    throw err
  }

  // The article is live from here, so a failure below must not look like a failed publish.
  let notification: NotificationResult
  try {
    if (draft.queueTopicId) {
      await markQueueTopicPosted({ id: draft.queueTopicId, publishedTitle: draft.title, publishedSlug: slug })
    }
    await pingIndexNow([`/blog/${slug}`, "/blog", "/sitemap.xml"])
    notification = await broadcastBlogNotification(draft.title, draft.excerpt, slug)
  } catch (err) {
    notification = { usersNotified: 0, pushesSent: 0, skipped: err instanceof Error ? err.message : "Notification failed." }
  }
  return { ok: true, title: draft.title, slug, notification }
}

// Deletes the draft and drops its topic, so the next run does not write it again.
export async function discardDraft(id: string, rev: string): Promise<{ ok: boolean; error?: string }> {
  const draft = await getReviewed(id, rev)
  if (!draft) return { ok: false, error: GONE }
  await mutate([{ delete: { id } }])
  if (draft.queueTopicId) await skipQueueTopic(draft.queueTopicId)
  return { ok: true }
}
