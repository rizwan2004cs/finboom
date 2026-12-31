import { BLOG_FACTS, type BlogFact } from "./facts"

// Exact checks a draft must pass before publishing. They catch known-wrong rules,
// not every possible error: a clean result does not prove an article is right.
export type FactIssue = { rule: string; sentence: string; message: string }

export function describeIssues(title: string, issues: FactIssue[]): string {
  const reasons = Array.from(new Set(issues.map((issue) => issue.message)))
  return `Not published: "${title}" failed the fact check. ${reasons.join(" ")}`
}

// Each reason once, with every sentence it applies to.
export function groupIssues(issues: FactIssue[]): { message: string; sentences: string[] }[] {
  return [...new Set(issues.map((issue) => issue.message))].map((message) => ({
    message,
    sentences: issues.filter((issue) => issue.message === message && issue.sentence).map((issue) => issue.sentence),
  }))
}

// "INR 1 lakh", "₹1,00,000", or the "1L" used in diagram labels.
const LAKH = (n: string) => `(?:(?:INR|Rs\\.?|₹)\\s*${n}(?:\\s*lakhs?\\b|,00,000|\\s*L\\b)|(?<![\\d.])${n}\\s?L\\b)`
const has = (pattern: string, flags = "i") => {
  const regex = new RegExp(pattern, flags)
  return (text: string) => regex.test(text)
}

// A sentence describing the past, or the change itself, may name an old rule.
const isHistory = has("\\b(until|previously|earlier|formerly|people used|replaced|no longer|older rule|before (1 |23 )?(april|july)|was (raised|reduced|cut|withdrawn))\\b")
const longTerm = has("LTCG|long[- ]term (capital )?gains?|long[- ]term capital")
const shortTerm = has("STCG|short[- ]term (capital )?gains?|short[- ]term capital")

type Rule = { id: string; message: string; test: (sentence: string) => boolean }

const RULES: Rule[] = [
  { id: "equity-ltcg", message: "Long-term equity gains are taxed at 12.5%, not 10%.", test: (s) => longTerm(s) && has("(tax(ed|able)?|rate|LTCG|STT)\\b[^.]{0,60}\\b10\\s?(%|percent)|\\b10\\s?(%|percent)[^.]{0,25}(tax|LTCG|on gains|over|above|after|\\()")(s) && !has("10\\s?(%|percent) (annual|average|return|of (your|the))")(s) },
  { id: "equity-ltcg", message: "The yearly exemption on long-term equity gains is INR 1.25 lakh, not INR 1 lakh.", test: (s) => (longTerm(s) || has("capital gains?|equity")(s)) && has(`${LAKH("1")}[^.]{0,50}(exempt|threshold|tax-free|LTCG exempt|in a financial year|per financial year|are taxed)|(exempt|tax-free|exceed\\w*|above|over|up to)[^.]{0,30}${LAKH("1")}`)(s) && has("exempt|tax")(s) },
  { id: "equity-stcg", message: "Short-term equity gains are taxed at 20%, not 15%.", test: (s) => (shortTerm(s) || has("less than (12 months|1 year|a year)|within (12 months|1 year|a year)")(s)) && has("\\b15\\s?(%|percent)")(s) && has("tax|STCG")(s) },
  { id: "indexation", message: "Indexation ended in July 2024, except as a choice on property bought before then.", test: (s) => has("20\\s?(%|percent)[^.]{0,60}indexation|(with|the|crucial|immense) (benefit of )?indexation benefits?|benefit of indexation|benefits? from indexation|indexation benefits\\b|due to indexation|indexation benefits? reduc")(s) && !has("without|no indexation|not |choose|option|23 July 2024|ended|withdrawn|removed|if eligible|what happened|unavailable|not calculating")(s) },
  { id: "debt-funds", message: "Debt funds have no 36-month rule: units bought from April 2023 are always taxed at slab rate.", test: (s) => has("debt|non-equity|gold|units")(s) && has("36 months|(3|three) years")(s) && (longTerm(s) || shortTerm(s)) },
  { id: "new-regime", message: "The new regime rebate covers taxable income up to INR 12 lakh, not INR 7 lakh.", test: (s) => has(LAKH("7"))(s) && has("rebate|87A|zero tax|no tax|tax-free")(s) },
  { id: "new-regime", message: "The new regime exempts the first INR 4 lakh, not INR 3 lakh.", test: (s) => has(LAKH("3"))(s) && has("new (tax )?regime")(s) && has("exempt|nil")(s) },
  { id: "tcs-remittance", message: "TCS on money sent abroad starts above INR 10 lakh, not INR 7 lakh.", test: (s) => (has(LAKH("7"))(s) || has("\\b7 lakh INR")(s)) && has("TCS|remit|LRS|abroad")(s) },
  { id: "nps-exit", message: "Most NPS subscribers may take 80% and must use 20% for an annuity, not 60% and 40%.", test: (s) => has("\\b(60|40)\\s?(%|percent)")(s) && has("annuit|lump|NPS")(s) && has("corpus|annuit")(s) && !has("government|exemption[^.]{0,30}was set|up to 60% of the corpus|80\\s?%")(s) },
  { id: "nps-lump-sum-tax", message: "It is not settled whether an NPS lump sum above 60% is tax-free.", test: (s) => has("\\b80\\s?(%|percent)")(s) && has("NPS|corpus|lump")(s) && has("tax[- ](free|exempt)|exempt")(s) && !has("not (yet )?(settled|clear)|unclear|tax advis|60\\s?(%|percent)[^.]{0,40}(tax[- ](free|exempt)|exempt)|(tax[- ](free|exempt)|exempt)[^.]{0,40}60\\s?(%|percent)")(s) },
  { id: "interest-tds", message: "Bank interest TDS starts above INR 50,000 (INR 1 lakh for seniors), not INR 40,000.", test: (s) => has("(INR|Rs\\.?|₹)\\s*40,000")(s) && has("(exceed\\w*|above|over|crosses|threshold)[^.]{0,30}40,000|40,000[^.]{0,40}(threshold|limit|for senior)")(s) && has("TDS|interest")(s) },
  { id: "form-121", message: "Forms 15G and 15H were replaced by Form 121 in April 2026.", test: (s) => has("form\\s?15\\s?[GH]\\b|\\b15[GH]\\b")(s) && !has("form 121|until march 2026|what happened|also required")(s) },
  { id: "sgb", message: "No new Sovereign Gold Bonds are being issued.", test: (s) => has("SGB|gold bond|RBI")(s) && has("subscription (window|period)|new tranche|series of tranches|(buy|purchase|apply for) [^.]{0,30}(SGBs?|gold bonds?) (from|through|via) [^.]{0,20}(bank|post office)")(s) && !has("no new|no longer|last issue")(s) },
  { id: "sgb", message: "Gold bond gains are tax-free only for original subscribers who hold to maturity.", test: (s) => has("SGB|gold bond")(s) && has("(tax[- ](free|exempt)|exempt)[^.]{0,60}matur|matur[^.]{0,60}(tax[- ](free|exempt)|exempt)")(s) && !has("original|does not apply|exchange")(s) },
]

export function splitSentences(markdown: string): string[] {
  return markdown
    .replace(/[`*]/g, "")
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[a-z0-9)%][.!?])\s+(?=[A-Z])/))
    .map((sentence) => sentence.trim())
    .filter(Boolean)
}

export function checkDraftFacts(
  draft: string,
  { today = new Date(), facts = BLOG_FACTS }: { today?: Date; facts?: BlogFact[] } = {}
): FactIssue[] {
  const issues: FactIssue[] = []
  for (const sentence of splitSentences(draft)) {
    if (isHistory(sentence)) continue
    for (const rule of RULES) {
      if (rule.test(sentence)) issues.push({ rule: rule.id, sentence, message: rule.message })
    }
  }

  if (has("PMVVY|Vaya Vandana")(draft) && !has("closed|discontinued|no longer")(draft)) {
    issues.push({ rule: "pmvvy", sentence: "", message: "PMVVY is closed to new buyers, and the article does not say so." })
  }

  const day = today.toISOString().slice(0, 10)
  for (const fact of facts) {
    if (fact.checkAgainBy < day && fact.mentions.test(draft)) {
      issues.push({ rule: `expired:${fact.id}`, sentence: "", message: `The "${fact.id}" fact was due to be checked again by ${fact.checkAgainBy}. Update facts.ts first.` })
    }
  }
  return issues
}
