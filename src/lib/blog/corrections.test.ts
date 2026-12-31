import { beforeEach, describe, expect, it, vi } from "vitest"

const { fetchDoc, mutate } = vi.hoisted(() => ({ fetchDoc: vi.fn(), mutate: vi.fn() }))
vi.mock("@/lib/sanity", () => ({ sanityClient: { fetch: fetchDoc } }))
vi.mock("./drafts", () => ({ mutate, SanityConflictError: class extends Error {} }))

import { applyCorrections, buildPatch, passagesOf, suggestCorrections } from "./corrections"

const span = (text: string, ...marks: string[]) => ({ _type: "span", _key: text.slice(0, 4), text, marks })
const article = () => ({
  _id: "a", _rev: "r1", title: "Gains", slug: "gains", excerpt: "Start early.", metaDescription: null,
  body: [
    { _type: "block", _key: "b1", style: "normal", children: [span("STCG on equity is taxed at "), span("15%", "strong"), span(" flat.")] },
    { _type: "table", _key: "t1", rows: [{ _key: "r", cells: [{ _key: "c1", text: "STCG on equity" }, { _key: "c2", text: "taxed at 15%" }] }] },
    { _type: "mermaid", _key: "m1", code: 'pie title Tax\n    "LTCG on equity (up to 1L tax-free)" : 20' },
    { _type: "callout", _key: "k1", items: ["Save first.", "Automate it."] },
  ],
})
const passage = (id: string) => passagesOf(article()).find((p) => p.id === id)?.text ?? ""

beforeEach(() => {
  vi.clearAllMocks()
  fetchDoc.mockResolvedValue(article())
})

describe("suggestCorrections", () => {
  it("asks only about outdated passages and pairs each with its fix", async () => {
    const suggest = vi.fn(async (items: { text: string }[]) => items.map((_, i) => `fix ${i}`))
    const { rev, suggestions, manual } = await suggestCorrections("gains", suggest)
    expect(rev).toBe("r1")
    expect(suggestions.map((s) => [s.id, s.after])).toEqual([["text:b1", "fix 0"], ["row:t1:0", "fix 1"], ["line:m1:1", "fix 2"]])
    expect(suggestions[0].before).toBe("STCG on equity is taxed at **15%** flat.")
    expect(manual).toEqual([])
    expect(mutate).not.toHaveBeenCalled()
  })

  it("reports a problem that belongs to the whole article", async () => {
    const pmvvy = { ...article(), body: [{ _type: "block", _key: "b", children: [span("PMVVY pays a pension.", "em")] }] }
    fetchDoc.mockResolvedValue(pmvvy)
    expect((await suggestCorrections("gains", vi.fn())).manual).toEqual([expect.stringContaining("PMVVY is closed")])
  })
})

describe("buildPatch", () => {
  it("keeps bold text, cell keys, indentation and untouched blocks", () => {
    const set = buildPatch(article(), [
      { id: "text:b1", before: passage("text:b1"), after: "STCG on equity is taxed at **20%** flat." },
      { id: "row:t1:0", before: passage("row:t1:0"), after: "STCG on equity | taxed at 20%" },
    ])
    expect(Object.keys(set)).toEqual(['body[_key=="b1"]', 'body[_key=="t1"]'])
    expect(set['body[_key=="b1"]']).toMatchObject({ style: "normal", children: [{ text: "STCG on equity is taxed at " }, { text: "20%", marks: ["strong"] }, { text: " flat." }] })
    expect(set['body[_key=="t1"]']).toMatchObject({ rows: [{ _key: "r", cells: [{ _key: "c1" }, { _key: "c2", text: "taxed at 20%" }] }] })
  })

  it("keeps a diagram line's indentation", () => {
    const set = buildPatch(article(), [{ id: "line:m1:1", before: passage("line:m1:1"), after: '"LTCG on equity (up to 1.25L tax-free)" : 20' }])
    expect(set).toMatchObject({ 'body[_key=="m1"]': { code: 'pie title Tax\n    "LTCG on equity (up to 1.25L tax-free)" : 20' } })
  })

  it.each([
    ["still states an old rule", "STCG on equity is taxed at 15%."],
    ["is empty", " "],
    ["adds a table column", "a | b"],
  ])("refuses text that %s", (_why, after) => {
    expect(() => buildPatch(article(), [{ id: "text:b1", before: passage("text:b1"), after }])).toThrow()
  })

  it("refuses a passage that no longer matches", () => {
    expect(() => buildPatch(article(), [{ id: "text:b1", before: "something else", after: "STCG is taxed at 20%." }])).toThrow("changed")
  })
})

describe("applyCorrections", () => {
  const change = () => [{ id: "line:m1:1", before: passage("line:m1:1"), after: '    "LTCG on equity (up to 1.25L tax-free)" : 20' }]

  it("writes only to the revision that was reviewed", async () => {
    expect(await applyCorrections("gains", "r1", change())).toEqual({ changed: 1 })
    expect(mutate).toHaveBeenCalledWith([{ patch: expect.objectContaining({ id: "a", ifRevisionID: "r1" }) }])
  })

  it("refuses an older revision or an empty list", async () => {
    await expect(applyCorrections("gains", "old", change())).rejects.toThrow("changed")
    await expect(applyCorrections("gains", "r1", [])).rejects.toThrow("at least one")
    expect(mutate).not.toHaveBeenCalled()
  })
})
