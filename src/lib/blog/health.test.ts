import { describe, expect, it } from "vitest"
import { hoursSince, isPostingStale, STALE_AFTER_HOURS } from "./health"

const NOW = Date.parse("2026-12-27T12:00:00Z")

describe("hoursSince", () => {
  it("measures whole hours back from now", () => {
    expect(hoursSince("2026-12-27T08:00:00Z", NOW)).toBe(4)
    expect(hoursSince("2026-12-25T12:00:00Z", NOW)).toBe(48)
  })

  it("is null for missing or unparseable input", () => {
    expect(hoursSince(null, NOW)).toBeNull()
    expect(hoursSince("not a date", NOW)).toBeNull()
  })
})

describe("isPostingStale", () => {
  it("flags a gap longer than a day and a half (one missed daily run)", () => {
    expect(STALE_AFTER_HOURS).toBe(36)
    expect(isPostingStale("2026-12-26T08:00:00Z", NOW)).toBe(false) // 28h
    expect(isPostingStale("2026-12-25T08:00:00Z", NOW)).toBe(true) // 52h
  })

  it("treats 'never posted' as stale", () => {
    expect(isPostingStale(null, NOW)).toBe(true)
  })
})
