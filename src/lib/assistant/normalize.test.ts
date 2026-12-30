import { describe, expect, it } from "vitest"
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/constants"
import { validateAction } from "./actions"
import { normalizeAction } from "./normalize"

const tx = (over: object) => ({ kind: "add_transaction", type: "expense", amount: 20, category: "food", date: "2026-12-30", summary: "x", ...over })

describe("normalizeAction", () => {
  it("turns every label into an id the validator accepts", () => {
    for (const c of EXPENSE_CATEGORIES) expect(normalizeAction(tx({ category: c.label }))).toMatchObject({ category: c.id })
    for (const c of INCOME_CATEGORIES) expect(normalizeAction(tx({ type: "income", category: c.label }))).toMatchObject({ category: c.id })
    expect(validateAction(tx({ category: "Food & Dining" }))).toBeNull()
    expect(validateAction(normalizeAction(tx({ category: "Food & Dining" })))).not.toBeNull()
  })
  it("leaves unknown values and other shapes alone", () => {
    expect(normalizeAction(tx({ category: "spaceships" }))).toMatchObject({ category: "spaceships" })
    expect(validateAction(normalizeAction(tx({ category: "transfer" })))).toBeNull()
    expect(normalizeAction(null)).toBeNull()
  })
})
