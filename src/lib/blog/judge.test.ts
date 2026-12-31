import { describe, expect, it, vi } from "vitest"
import { acceptFix, claimsIn, MAX_REVIEW_ROUNDS, reviewAndFix } from "./judge"

const GOOD = "STCG on equity funds is taxed at 20%."
const OLD = "STCG on equity funds is taxed at 15%."
const isJudge = (prompt: string) => prompt.startsWith("You check")
const ask = (judge: (prompt: string) => unknown, fix: (prompt: string) => unknown = () => ({ fixes: [] })) =>
  vi.fn(async (prompt: string) => (isJudge(prompt) ? judge(prompt) : fix(prompt))) as never

describe("claimsIn", () => {
  it("keeps exact sentences with figures or rules, and skips images, fences and prose", () => {
    const markdown = `Money is personal.\n\n${GOOD} Start early and stay calm.\n\n![Chart 2026](https://x.test/1.jpg)\n\n| Tax | Rate 20% |\n|---|---|\n\`\`\`mermaid`
    expect(claimsIn(markdown)).toEqual([GOOD, "| Tax | Rate 20% |"])
  })
})

describe("acceptFix on diagram lines", () => {
  const slice = '"LTCG (up to 1L tax-free)" : 20'
  const node = "D --> F[Taxed at 20% with indexation]"
  it.each([
    [slice, '"LTCG (up to 1.25L tax-free)" : 20', true],
    [slice, '"LTCG (up to 1.25L tax-free)" : 12.5', false],
    [slice, "LTCG (up to 1.25L tax-free) : 20", false],
    [node, "D --> F[Taxed at 12.5% without indexation]", true],
    [node, "D --> F[Taxed at 12.5% (no indexation)]", false],
  ])("%s => %s: %s", (before, after, accepted) => {
    expect(acceptFix(before, after)).toBe(accepted ? after : null)
  })

  it("replaces typographic spaces and hyphens", () => {
    expect(acceptFix("Gains are taxed.", "Gains are tax\u2011free\u202fnow.")).toBe("Gains are tax-free now.")
  })
})

describe("reviewAndFix", () => {
  it("leaves a clean draft alone after one check", async () => {
    const model = ask(() => ({ findings: [] }))
    expect(await reviewAndFix(GOOD, model)).toEqual({ content: GOOD, notes: [], fixed: 0 })
    expect(model).toHaveBeenCalledTimes(1)
  })

  it("rewrites only the wrong sentence, then checks again", async () => {
    const result = await reviewAndFix(`Keep this.\n\n${OLD} Save INR 500 a month.`, ask(() => ({ findings: [] }), () => ({ fixes: [{ n: 1, text: GOOD }] })))
    expect(result).toEqual({ content: `Keep this.\n\n${GOOD} Save INR 500 a month.`, notes: [], fixed: 1 })
  })

  it.each([
    ["states another old rule", OLD, "STCG on shares is taxed at 15%."],
    ["breaks a table row", "| STCG on equity taxed | 15% |", "STCG is taxed at 20%."],
    ["is empty", OLD, ""],
  ])("refuses a rewrite that %s, and tells the editor", async (_why, original, text) => {
    const result = await reviewAndFix(original, ask(() => ({ findings: [] }), () => ({ fixes: [{ n: 1, text }] })))
    expect(result.content).toBe(original)
    expect(result.notes).toMatchObject([{ kind: "wrong", sentence: original }])
  })

  it("passes unverified claims to the editor without rewriting them", async () => {
    const model = ask(() => ({ findings: [{ n: 1, kind: "unverified", reason: "Not in the rules." }] }))
    expect(await reviewAndFix("The fee is capped at 2%.", model)).toMatchObject({ fixed: 0, notes: [{ kind: "unverified" }] })
    expect(model).toHaveBeenCalledTimes(1)
  })

  it("leaves pie chart slices to the editor", async () => {
    const slice = '"STCG on equity taxed 15%" : 15'
    const model = ask(() => ({ findings: [] }), () => ({ fixes: [{ n: 1, text: '"STCG" : 20' }] }))
    expect(await reviewAndFix(slice, model)).toMatchObject({ content: slice, fixed: 0, notes: [{ kind: "wrong" }] })
  })

  it("ignores findings about sentences that do not exist", async () => {
    const model = ask(() => ({ findings: [{ n: 99, kind: "wrong", reason: "x" }, null] }))
    expect((await reviewAndFix(GOOD, model)).notes).toEqual([])
  })

  it.each([
    ["quotes words that are not there", { says: "1L", should: "INR 1.25 lakh" }],
    ["proposes what it already says", { says: "20%", should: "20%" }],
    ["quotes nothing", {}],
  ])("drops a complaint that %s", async (_why, quote) => {
    const model = ask(() => ({ findings: [{ n: 1, kind: "wrong", reason: "x", ...quote }] }))
    expect(await reviewAndFix(GOOD, model)).toEqual({ content: GOOD, notes: [], fixed: 0 })
  })

  it("matches findings to the right sentence in a long article", async () => {
    const markdown = Array.from({ length: 50 }, (_, i) => `Fund number ${i + 1} charges a fee.`).join("\n\n")
    const model = ask((prompt) => ({ findings: prompt.includes("Fund number 50") ? [{ n: 15, kind: "unverified", reason: "x" }] : [] }))
    expect((await reviewAndFix(markdown, model)).notes).toMatchObject([{ sentence: "Fund number 50 charges a fee." }])
  })

  it("stops after the last round and ends on a check, never a rewrite", async () => {
    let i = 0
    const model = ask(() => ({ findings: [{ n: 1, kind: "wrong", says: "percent", should: "rupees", reason: "Still wrong." }] }), () => ({ fixes: [{ n: 1, text: `The cap is ${++i} percent.` }] }))
    const result = await reviewAndFix("The cap is 9 percent.", model)
    expect(model).toHaveBeenCalledTimes(MAX_REVIEW_ROUNDS * 2 - 1)
    expect(result.notes).toMatchObject([{ kind: "wrong", sentence: result.content }])
  })

  it("says so when the judge could not run", async () => {
    const result = await reviewAndFix(GOOD, ask(() => { throw new Error("quota") }))
    expect(result).toMatchObject({ content: GOOD, notes: [{ kind: "not-run", reason: "quota" }] })
  })
})
