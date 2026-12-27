import { describe, expect, it } from "vitest"
import { createFailureBreaker } from "./breaker"

describe("createFailureBreaker", () => {
  it("trips on the third consecutive failure of one kind inside the window", () => {
    const b = createFailureBreaker({ windowMs: 120_000, maxFailures: 3 })
    expect(b.recordFailure("add_transaction", 0)).toBe(false)
    expect(b.recordFailure("add_transaction", 10_000)).toBe(false)
    expect(b.recordFailure("add_transaction", 20_000)).toBe(true)
  })

  it("forgets failures older than the window", () => {
    const b = createFailureBreaker({ windowMs: 120_000, maxFailures: 3 })
    b.recordFailure("add_transaction", 0)
    b.recordFailure("add_transaction", 10_000)
    expect(b.recordFailure("add_transaction", 200_000)).toBe(false)
  })

  it("a success resets that kind, and kinds are independent", () => {
    const b = createFailureBreaker({ windowMs: 120_000, maxFailures: 3 })
    b.recordFailure("add_transaction", 0)
    b.recordFailure("add_transaction", 1_000)
    b.recordSuccess("add_transaction")
    expect(b.recordFailure("add_transaction", 2_000)).toBe(false)
    b.recordFailure("set_budget", 3_000)
    b.recordFailure("set_budget", 4_000)
    expect(b.recordFailure("add_transaction", 5_000)).toBe(false)
  })
})
