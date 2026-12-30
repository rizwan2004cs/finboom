import { describe, expect, it } from "vitest"
import { expenseMadeByMarkPaid } from "./sip-undo"

describe("expenseMadeByMarkPaid", () => {
  const expense = "2026-12-05T10:00:00.000Z"
  it("allows removing the expense Mark paid created moments earlier", () => {
    expect(expenseMadeByMarkPaid("2026-12-05T10:00:00.400Z", expense)).toBe(true)
  })
  it("protects an expense that was already there", () => {
    expect(expenseMadeByMarkPaid("2026-12-06T09:00:00Z", expense)).toBe(false)
    expect(expenseMadeByMarkPaid("2026-12-05T09:59:00Z", expense)).toBe(false)
  })
  it("protects the expense when a time is missing or unreadable", () => {
    expect(expenseMadeByMarkPaid(null, expense)).toBe(false)
    expect(expenseMadeByMarkPaid("2026-12-05T10:00:00Z", undefined)).toBe(false)
  })
})
