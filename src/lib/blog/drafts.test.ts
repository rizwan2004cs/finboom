import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { fetchDoc, notify, markPosted, skipTopic } = vi.hoisted(() => ({
  fetchDoc: vi.fn(), notify: vi.fn(), markPosted: vi.fn(), skipTopic: vi.fn(),
}))
vi.mock("@/lib/sanity", () => {
  const client = { fetch: fetchDoc, withConfig: () => client, config: () => ({ projectId: "p", dataset: "d" }) }
  return { sanityClient: client }
})
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }))
vi.mock("./notify", () => ({ broadcastBlogNotification: notify }))
vi.mock("./topic-queue", () => ({ markQueueTopicPosted: markPosted, skipQueueTopic: skipTopic }))

import { discardDraft, publishDraft, publishMutations, type WaitingDraft } from "./drafts"

const draft = (text = "Start an emergency fund with three months of expenses."): WaitingDraft => ({
  _id: "drafts.abc", _rev: "r1", _type: "post", title: "Emergency Fund Basics", excerpt: "Start small.",
  slug: { _type: "slug", current: "emergency-fund-basics" }, awaitingReview: true, queueTopicId: "t1", reviewNotes: [], sentencesFixed: 1,
  body: [{ _type: "block", children: [{ text }] }],
})
const mutate = vi.fn()

beforeEach(() => {
  vi.stubEnv("SANITY_EDITOR_TOKEN", "test")
  vi.stubGlobal("fetch", mutate)
  mutate.mockResolvedValue(new Response("{}"))
  notify.mockResolvedValue({ usersNotified: 1, pushesSent: 0, emailsSent: 1 })
})
afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("publishDraft", () => {
  it("publishes, marks the topic posted and notifies once", async () => {
    fetchDoc.mockResolvedValueOnce(draft()).mockResolvedValueOnce(["emergency-fund-basics"])
    const result = await publishDraft("drafts.abc", "r1")
    expect(result).toMatchObject({ ok: true, slug: expect.stringMatching(/^emergency-fund-basics-\d{4}/) })
    expect(notify).toHaveBeenCalledTimes(1)
    expect(markPosted).toHaveBeenCalledWith(expect.objectContaining({ id: "t1" }))
  })

  it("does not publish or notify when the draft states an old rule", async () => {
    fetchDoc.mockResolvedValueOnce(draft("STCG on equity funds is taxed at a flat rate of 15%."))
    expect(await publishDraft("drafts.abc", "r1")).toMatchObject({ ok: false, issues: [{ rule: "equity-stcg" }] })
    expect(mutate).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })

  it("does not notify when the draft was already handled or changed", async () => {
    fetchDoc.mockResolvedValueOnce(null)
    expect((await publishDraft("drafts.abc", "old")).ok).toBe(false)
    fetchDoc.mockResolvedValueOnce(draft()).mockResolvedValueOnce([])
    mutate.mockResolvedValueOnce(new Response("{}", { status: 409 }))
    expect((await publishDraft("drafts.abc", "r1")).ok).toBe(false)
    expect(notify).not.toHaveBeenCalled()
  })

  it("still reports success when only the notification fails", async () => {
    fetchDoc.mockResolvedValueOnce(draft()).mockResolvedValueOnce([])
    notify.mockRejectedValueOnce(new Error("mail down"))
    expect(await publishDraft("drafts.abc", "r1")).toMatchObject({ ok: true, notification: { skipped: "mail down" } })
  })
})

it("keeps review-only fields out of the public article", () => {
  const [patch, create, remove] = publishMutations(draft(), "s", "2027-01-01T00:00:00Z")
  expect(patch).toMatchObject({ patch: { ifRevisionID: "r1" } })
  expect(create.create).toMatchObject({ _id: "abc", _type: "post", publishedAt: "2027-01-01T00:00:00Z" })
  for (const key of ["_rev", "awaitingReview", "queueTopicId", "reviewNotes", "sentencesFixed"]) expect(create.create).not.toHaveProperty(key)
  expect(remove).toEqual({ delete: { id: "drafts.abc" } })
})

it("discards the draft and skips its topic", async () => {
  fetchDoc.mockResolvedValueOnce(draft())
  expect(await discardDraft("drafts.abc", "r1")).toEqual({ ok: true })
  expect(skipTopic).toHaveBeenCalledWith("t1")
  expect(notify).not.toHaveBeenCalled()
})
