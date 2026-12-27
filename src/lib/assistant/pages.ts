// Pages the assistant can open ("take me to goals"). One static catalogue is
// the single source for the model's vocabulary and for validating whatever
// path it proposes, so a hallucinated or external URL can never be followed.

export type AssistantPage = { label: string; path: string; about: string }

export const ASSISTANT_PAGES: AssistantPage[] = [
  { label: "Dashboard", path: "/dashboard", about: "overview, net worth, home" },
  { label: "Assets", path: "/dashboard/assets", about: "investments, stocks, mutual funds, portfolio" },
  { label: "Liabilities", path: "/dashboard/liabilities", about: "loans, EMIs" },
  { label: "Transactions", path: "/dashboard/transactions", about: "expenses, income, spending history" },
  { label: "Cash & Bank", path: "/dashboard/accounts", about: "bank accounts, credit cards, bills, transfers" },
  { label: "Budget", path: "/dashboard/budget", about: "monthly category limits" },
  { label: "Parties", path: "/dashboard/parties", about: "money lent or borrowed, people, receivables" },
  { label: "Goals", path: "/dashboard/goals", about: "savings goals" },
  { label: "SIPs", path: "/dashboard/sips", about: "monthly investment plans" },
  { label: "Snapshots", path: "/dashboard/snapshots", about: "net worth history over time" },
  { label: "Wealth Check", path: "/dashboard/health", about: "financial health score" },
  { label: "Profiles", path: "/dashboard/profiles", about: "family or business profiles" },
  { label: "Settings", path: "/dashboard/settings", about: "theme, currency, PIN lock, export, notifications" },
  { label: "Calculators", path: "/dashboard/calculators", about: "SIP, FD, tax and other calculators" },
  { label: "Blog", path: "/dashboard/blog", about: "articles and guides" },
  { label: "Feature Board", path: "/dashboard/features", about: "suggest or vote on features" },
]

const PATHS = new Set(ASSISTANT_PAGES.map((p) => p.path))

export function isAssistantPagePath(path: unknown): path is string {
  return typeof path === "string" && PATHS.has(path)
}
