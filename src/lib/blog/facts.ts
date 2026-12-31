// The rates and rules FinBoom articles may state. The writer prompt is given
// these instead of relying on the model's memory, and fact-check.ts blocks drafts
// that contradict them. When a rule changes, update the entry and both dates.
//
// `confirmed: false` means sources disagree: articles must not state it as fact.
export type BlogFact = {
  id: string
  // What readers see beside the source link.
  label: string
  // Which drafts this fact matters to.
  mentions: RegExp
  rule: string
  source: string
  checkedOn: string
  checkAgainBy: string
  confirmed: boolean
}

// Union Budget day is 1 February, the usual moment for tax rules to change.
const AFTER_BUDGET = "2027-02-02"
const CHECKED = "2026-12-31"

const tax = (id: string, label: string, mentions: RegExp, rule: string, source: string, confirmed = true): BlogFact => ({
  id, label, mentions, rule, source, confirmed, checkedOn: CHECKED, checkAgainBy: AFTER_BUDGET,
})

export const BLOG_FACTS: BlogFact[] = [
  tax("equity-ltcg", "Long-term gains on shares and equity funds", /LTCG|long-term capital gain/i, "Listed shares and equity funds held more than 12 months: 12.5% on gains above INR 1.25 lakh a year, no indexation.", "https://pib.gov.in/PressReleasePage.aspx?PRID=2036604"),
  tax("equity-stcg", "Short-term gains on shares and equity funds", /STCG|short-term capital gain/i, "Listed shares and equity funds held 12 months or less: 20%.", "https://pib.gov.in/PressReleasePage.aspx?PRID=2036604"),
  tax("debt-funds", "Tax on debt funds", /debt (mutual )?fund|liquid fund/i, "Debt fund units bought on or after 1 April 2023: always slab rate. Units bought earlier: 12.5% without indexation after 24 months, else slab rate.", "https://freefincal.com/budget-2024-faq-on-capital-gains-taxation/"),
  tax("property", "Tax on selling property", /property|real estate/i, "Property held more than 24 months: 12.5% without indexation. Resident individuals and HUFs who bought before 23 July 2024 may choose 20% with indexation. NRIs may not.", "https://taxmann.com/post/blog/key-amendments-to-capital-gains-provisions-under-the-finance-no-2-act"),
  tax("gold", "Tax on selling gold", /gold/i, "Long-term gains on gold: 12.5% without indexation, after 24 months for physical gold and gold funds and after 12 months for gold ETFs.", "https://freefincal.com/budget-2024-faq-on-capital-gains-taxation/"),
  tax("sgb", "Sovereign Gold Bonds", /SGB|sovereign gold bond/i, "No new Sovereign Gold Bonds since February 2024; existing ones trade on the exchange. From 1 April 2026 gains are tax-free only for original subscribers who hold to maturity. The 2.5% interest is taxable.", "https://www.nism.ac.in/blog/how-budget-2026-changes-sovereign-gold-bond-sgb-taxation"),
  tax("foreign-shares", "Tax on foreign shares", /foreign (stock|share)|US stock/i, "Foreign shares held more than 24 months: 12.5% without indexation, and the INR 1.25 lakh exemption does not apply.", "https://www.businesstoday.in/personal-finance/story/indian-stocks-vs-us-stocks-why-the-rs-1-25-lakh-capital-gains-tax-benefit-does-not-apply-equally-573807-2026-12-16"),
  tax("international-funds", "Tax on international funds", /international (mutual )?fund|overseas fund/i, "Tax on international fund units bought between April 2023 and March 2025.", "https://amfiindia.com/investor-corner/knowledge-center/tax-corner.html", false),
  tax("tcs-remittance", "Tax collected on money sent abroad", /TCS|LRS|remittance/, "Tax collected on money sent abroad to invest: 20% above INR 10 lakh a year.", "https://www.businesstoday.in/personal-finance/tax/story/budget-2025-tcs-threshold-for-foreign-remittances-hiked-to-rs10-lakh-what-it-means-for-you-462983-2025-02-01"),
  tax("new-regime", "Income tax slabs", /new (tax )?regime|income tax slab/i, "New regime 2026-27: nil to INR 4 lakh, 5% to 8, 10% to 12, 15% to 16, 20% to 20, 25% to 24, 30% above INR 24 lakh. No tax on taxable income up to INR 12 lakh after rebate. Standard deduction INR 75,000 (old regime INR 50,000).", "https://www.businesstoday.in/personal-finance/tax/story/tax-slabs-fy-2026-27-what-budget-2026-changed-for-individual-taxpayers-and-which-regime-works-best-514044-2026-02-01"),
  tax("interest-tds", "TDS on bank interest", /TDS/, "Banks deduct TDS once interest passes INR 50,000 a year, or INR 1 lakh for senior citizens.", "https://www.business-standard.com/budget/news/fixed-depositors-your-tds-limit-hiked-to-rs-50-000-rs-1-lakh-for-seniors-125020101255_1.html"),
  tax("form-121", "Form 121, which replaced 15G and 15H", /form 1(5[GH]|21)/i, "Form 121 replaced Forms 15G and 15H from 1 April 2026. It needs nil estimated tax for the year.", "https://taxguru.in/income-tax/income-tax-form-121-replaces-15g-15h-faqs-guidance-note.html"),
  { id: "nps-exit", label: "NPS withdrawal rules", mentions: /NPS|National Pension System/, rule: "NPS at normal exit: non-government subscribers with larger balances may take up to 80% as a lump sum and must use at least 20% for an annuity. Government subscribers: 60% and 40%.", source: "https://www.businesstoday.in/personal-finance/retirement-planning/story/pfrda-eases-nps-exit-rules-for-non-government-subscribers-lowers-mandatory-annuity-to-20-507010-2025-12-17", checkedOn: CHECKED, checkAgainBy: "2027-06-30", confirmed: true },
  tax("nps-lump-sum-tax", "Tax on an NPS lump sum", /NPS|National Pension System/, "Tax on the part of an NPS lump sum between 60% and 80% of the corpus.", "https://www.businesstoday.in/personal-finance/retirement-planning/story/pfrda-eases-nps-exit-rules-for-non-government-subscribers-lowers-mandatory-annuity-to-20-507010-2025-12-17", false),
  { id: "pmvvy", label: "PMVVY closing", mentions: /PMVVY|Vaya Vandana/i, rule: "PMVVY has been closed to new buyers since 31 March 2023. Existing policies continue.", source: "https://zeenews.india.com/personal-finance/these-two-lic-schemes-ending-today-for-investments-check-calculator-benefits-2589642.html", checkedOn: CHECKED, checkAgainBy: "2027-12-31", confirmed: true },
  { id: "small-savings", label: "Small savings rates", mentions: /PPF|SCSS|Sukanya|NSC\b/, rule: "October to December 2026 rates: PPF 7.1%, SCSS 8.2%, Sukanya Samriddhi 8.2%, NSC 7.7%. Reviewed every quarter, so always name the quarter. SCSS limit INR 30 lakh per person.", source: "https://upstox.com/news/personal-finance/investing/small-savings-scheme-interest-rates-for-january-march-2027-announcement-on-december-31/article-205785/", checkedOn: CHECKED, checkAgainBy: "2027-01-01", confirmed: true },
]

export function buildFactsBlock(facts: BlogFact[] = BLOG_FACTS): string {
  const list = (confirmed: boolean) => facts.filter((f) => f.confirmed === confirmed).map((f) => `- ${f.rule}`).join("\n")
  return `CURRENT RULES (use these for every tax rate, limit and scheme status; they override what you remember):
${list(true)}

NOT SETTLED (do not state these as fact; tell the reader to ask a tax adviser):
${list(false)}

If a rate, limit or deadline is not listed above, leave the number out. Never guess it.`
}
