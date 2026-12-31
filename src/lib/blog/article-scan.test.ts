import { describe, expect, it } from "vitest"
import vercelConfig from "../../../vercel.json"
import { articleText, describeScan, scanArticles, type PublishedArticle } from "./article-scan"

const today = new Date("2026-12-31T06:00:00Z")
const OLD_RULE = "Long-term capital gains above INR 1 lakh are taxed at 10%."
const paragraph = (...parts: string[]) => ({ _type: "block", children: parts.map((text) => ({ text })) })
const article = (slug: string, body: PublishedArticle["body"], extra = {}): PublishedArticle => ({ title: slug, slug, body, ...extra })

describe("scanArticles", () => {
  it.each([
    ["a paragraph split across spans", [paragraph("Long-term capital gains above ", "INR 1 lakh", " are taxed at 10%.")]],
    ["a table row", [{ _type: "table", rows: [{ cells: [{ text: "LTCG" }, { text: "taxed at 10%" }] }] }]],
    ["a key points box", [{ _type: "callout", items: ["Budget early", OLD_RULE] }]],
    ["a diagram", [{ _type: "mermaid", code: OLD_RULE }]],
  ])("finds an old rule in %s", (_where, body) => {
    expect(scanArticles([article("a", body)], { today }).outdated.map((a) => a.slug)).toEqual(["a"])
  })

  it("checks the search description too", () => {
    expect(scanArticles([article("a", [], { metaDescription: OLD_RULE })], { today }).outdated).toHaveLength(1)
  })

  it("passes a current article, and one with no body or only an image", () => {
    const articles = [
      article("ok", [paragraph("Long-term capital gains above INR 1.25 lakh are taxed at 12.5%.")]),
      article("empty", null),
      article("image", [{ _type: "externalImage" }]),
    ]
    expect(scanArticles(articles, { today })).toMatchObject({ scanned: 3, outdated: [] })
    expect(articleText(articles[1])).toBe("empty")
  })

  it("lists an expired fact once, not against every article", () => {
    const articles = ["a", "b"].map((slug) => article(slug, [paragraph("PPF is a long-term savings scheme.")]))
    const scan = scanArticles(articles, { today: new Date("2027-01-04T04:30:00Z") })
    expect(scan.outdated).toEqual([])
    expect(scan.expiredFacts).toEqual([{ id: "small-savings", checkAgainBy: "2027-01-01", articles: 2 }])
  })
})

describe("describeScan", () => {
  it("sends nothing when there is nothing to act on", () => {
    expect(describeScan({ scanned: 5, outdated: [], expiredFacts: [] })).toBeNull()
  })

  it("names the article, its link, the sentence and the current rule", () => {
    const report = describeScan(scanArticles([article("old-guide", [paragraph(OLD_RULE)])], { today }))
    expect(report?.subject).toBe("FinBoom blog: 1 outdated article")
    for (const text of ["/blog/old-guide", OLD_RULE, "12.5%, not 10%"]) expect(report?.body).toContain(text)
  })

  it("gives each reason once, with every sentence under it", () => {
    const other = "STCG on equity funds is taxed at a flat rate of 15%."
    const again = "STCG on shares is taxed at 15%."
    const body = describeScan(scanArticles([article("a", [paragraph(other), paragraph(again)])], { today }))?.body ?? ""
    expect(body.split("Short-term equity gains are taxed at 20%")).toHaveLength(2)
    expect(body).toContain(other)
    expect(body).toContain(again)
  })
})

it("is scheduled once a week", () => {
  expect(vercelConfig.crons).toContainEqual({ path: "/api/cron/article-scan", schedule: "30 4 * * 1" })
})
