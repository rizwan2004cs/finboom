import { describe, expect, it } from "vitest"
import { validateAction } from "./actions"

// Golden set: for each phrase, the action JSON a correct model reply should
// contain. This checks the VALIDATOR accepts every correct shape (and rejects
// the near-misses), so a refactor of actions.ts can't silently break a flow.
// It does not call a model; a live NL→action eval would need an API key.

const OK: [string, Record<string, unknown>][] = [
  ["spent 250 on lunch", { kind: "add_transaction", type: "expense", amount: 250, category: "food", date: "2026-12-27", summary: "Add ₹250 expense · Lunch" }],
  ["got 50000 salary", { kind: "add_transaction", type: "income", amount: 50000, category: "salary", date: "2026-12-27", summary: "Add ₹50,000 income" }],
  ["lent 2000 to Vijay", { kind: "add_party_transaction", type: "lent", amount: 2000, party_id: "p1", date: "2026-12-27", summary: "Lent ₹2,000 to Vijay" }],
  ["Vijay paid me back 500", { kind: "add_party_transaction", type: "received_back", amount: 500, party_id: "p1", date: "2026-12-27", summary: "Vijay paid back ₹500" }],
  ["set food budget 8000", { kind: "set_budget", category: "food", amount: 8000, month: "2026-12", summary: "Food budget ₹8,000" }],
  ["mark my SIP paid", { kind: "mark_sip_paid", sip_id: "s1", month: "2026-12", summary: "Mark SIP paid" }],
  ["delete that last expense", { kind: "delete_transaction", transaction_id: "t1", summary: "Delete expense" }],
  ["open parties", { kind: "navigate", path: "/dashboard/parties", summary: "Opening Parties" }],
  ["show my goals", { kind: "navigate", path: "/dashboard/goals", summary: "Opening Goals" }],
  ["what did I spend in November", { kind: "query", scope: "transactions", date_from: "2026-11-01", date_to: "2026-11-30", summary: "Looking up November" }],
]

const BAD: [string, Record<string, unknown>][] = [
  ["negative amount", { kind: "add_transaction", type: "expense", amount: -5, category: "food", date: "2026-12-27", summary: "x" }],
  ["transfer as plain transaction", { kind: "add_transaction", type: "expense", amount: 5, category: "transfer", date: "2026-12-27", summary: "x" }],
  ["bad date", { kind: "add_transaction", type: "expense", amount: 5, category: "food", date: "yesterday", summary: "x" }],
  ["party entry with no party", { kind: "add_party_transaction", type: "lent", amount: 5, date: "2026-12-27", summary: "x" }],
  ["navigate off-catalogue", { kind: "navigate", path: "/dashboard/admin", summary: "x" }],
  ["unknown kind", { kind: "drop_table", summary: "x" }],
  ["missing summary", { kind: "navigate", path: "/dashboard" }],
]

describe("assistant golden actions", () => {
  it.each(OK)("accepts: %s", (_phrase, action) => {
    expect(validateAction(action)).not.toBeNull()
  })
  it.each(BAD)("rejects: %s", (_why, action) => {
    expect(validateAction(action)).toBeNull()
  })
})
