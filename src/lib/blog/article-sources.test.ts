import { describe, expect, it } from "vitest"
import { getArticleSources, getUpdatedDate } from "./article-sources"
import { BLOG_FACTS } from "./facts"

const today = new Date("2026-12-31T06:00:00Z")
const article = (text: string) => ({ title: "Guide", slug: "guide", body: [{ _type: "block", children: [{ text }] }] })
const labels = (text: string, on = today) => getArticleSources(article(text), { today: on }).map((source) => source.label)

describe("getArticleSources", () => {
  it("cites what the article discusses, most discussed first, and skips passing mentions", () => {
    expect(labels("PPF, PPF, PPF and PPF. TDS, TDS and TDS. One LTCG mention.")).toEqual(["Small savings rates", "TDS on bank interest"])
  })

  it("cites nothing when the article still states an old rule", () => {
    expect(labels("PPF, PPF, PPF. STCG on equity funds is taxed at 15%.")).toEqual([])
  })

  it("drops a fact once its check date has passed", () => {
    expect(labels("PPF, PPF, PPF.", new Date("2027-01-02T06:00:00Z"))).toEqual([])
  })

  it("never cites an unsettled rule", () => {
    expect(labels("NPS, NPS, NPS, NPS.")).toEqual(["NPS withdrawal rules"])
  })

  it("has a label and an https source for every fact", () => {
    for (const fact of BLOG_FACTS) {
      expect(fact.label).not.toBe("")
      expect(new URL(fact.source).protocol).toBe("https:")
    }
  })
})

it("shows an update date only when the article changed after its first day", () => {
  expect(getUpdatedDate("2026-05-01T08:00:00Z", "2026-05-01T09:00:00Z")).toBeNull()
  expect(getUpdatedDate("2026-05-01T08:00:00Z")).toBeNull()
  expect(getUpdatedDate("2026-05-01T08:00:00Z", "2026-12-31T09:00:00Z")).toBe("2026-12-31T09:00:00Z")
})
