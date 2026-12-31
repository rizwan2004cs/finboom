import { describe, expect, it } from "vitest"
import { checkDraftFacts, describeIssues } from "./fact-check"
import { BLOG_FACTS, buildFactsBlock } from "./facts"

const today = new Date("2026-12-31T06:00:00Z")
const rules = (draft: string) => checkDraftFacts(draft, { today }).map((issue) => issue.rule)

describe("checkDraftFacts", () => {
  it.each([
    ["equity-ltcg", "Long-term capital gains above INR 1 lakh are taxed at 10%."],
    ["equity-ltcg", "Use the `₹1 Lakh` LTCG exemption for equity every year."],
    ["equity-ltcg", '"LTCG on Equity MF (up to 1L tax-free)" : 20'],
    ["equity-stcg", "STCG on equity funds is taxed at a flat rate of 15%."],
    ["indexation", "LTCG on property is taxed at 20% with indexation benefits."],
    ["debt-funds", "Debt fund units held for more than 36 months qualify as long-term capital gains."],
    ["new-regime", "With the Section 87A rebate, income up to INR 7 lakh is tax-free."],
    ["tcs-remittance", "A 20 percent TCS applies to LRS remittances above 7 Lakh INR."],
    ["nps-exit", "The remaining 40% of the NPS corpus must be used to purchase an annuity."],
    ["nps-lump-sum-tax", "Up to 80% of the NPS corpus can be withdrawn as a lump sum, which is fully tax-free."],
    ["interest-tds", "Banks deduct TDS when interest exceeds INR 40,000 in a financial year."],
    ["form-121", "Submit Form 15H to your bank in April."],
    ["sgb", "SGBs offer tax-free capital gains if held to maturity."],
    ["pmvvy", "PMVVY pays a guaranteed pension for 10 years."],
  ])("blocks an outdated %s statement", (rule, draft) => {
    expect(rules(draft)).toContain(rule)
  })

  it.each([
    "Long-term capital gains above INR 1.25 lakh are taxed at 12.5%.",
    "STCG on equity funds is taxed at 20%.",
    "An equity fund with a 10% annual return can double your money.",
    "Long-term gains on property are taxed at 12.5% without indexation.",
    "Until March 2026, people under 60 used Form 15G.",
    "PMVVY closed to new buyers in March 2023.",
    "SGB gains are tax-free at maturity only for original subscribers.",
    "Your EMI may be INR 40,000 a month at 8.5% interest.",
    "Save INR 1 lakh for emergencies.",
    "You may take 80% of the NPS corpus as a lump sum, of which 60% is tax-free; ask a tax adviser about the rest.",
    "Since indexation benefits have been removed for gold, the flat 12.5% rate applies.",
    "LTCG above 1.25L is taxed at 12.5%, and gains under it are tax-free.",
  ])("accepts: %s", (draft) => {
    expect(rules(draft)).toEqual([])
  })

  it("accepts every confirmed rule in the facts sheet", () => {
    for (const fact of BLOG_FACTS.filter((f) => f.confirmed)) expect(rules(fact.rule)).toEqual([])
  })

  it("blocks drafts that rely on a fact past its check date, and only those", () => {
    const later = new Date("2027-01-02T06:00:00Z")
    expect(checkDraftFacts("PPF is a savings scheme.", { today: later }).map((i) => i.rule)).toEqual(["expired:small-savings"])
    expect(checkDraftFacts("Keep a monthly budget.", { today: later })).toEqual([])
  })
})

describe("describeIssues", () => {
  it("names the draft and gives each reason once", () => {
    const issue = { rule: "sgb", sentence: "x", message: "No new Sovereign Gold Bonds are being issued." }
    expect(describeIssues("Gold", [issue, issue])).toBe(
      'Not published: "Gold" failed the fact check. No new Sovereign Gold Bonds are being issued.'
    )
  })
})

describe("facts sheet", () => {
  it("has a source and dates for every fact, with unique ids", () => {
    expect(new Set(BLOG_FACTS.map((f) => f.id)).size).toBe(BLOG_FACTS.length)
    for (const fact of BLOG_FACTS) {
      expect(fact.source).toMatch(/^https:\/\//)
      expect(fact.checkAgainBy > fact.checkedOn).toBe(true)
    }
  })

  it("keeps unsettled rules apart from confirmed ones", () => {
    const [confirmed, unsettled] = buildFactsBlock().split("NOT SETTLED")
    expect(confirmed).not.toContain("between 60% and 80%")
    expect(unsettled).toContain("between 60% and 80%")
  })
})
