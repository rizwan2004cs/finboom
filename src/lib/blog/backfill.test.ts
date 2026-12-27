import { describe, expect, it } from "vitest"
import { backfillTimestamp, findMissingDays } from "./backfill"

// Noon UTC on 27 Dec 2026: the morning post (08:25 UTC) is already due today.
const NOW = Date.parse("2026-12-27T12:00:00Z")

describe("findMissingDays", () => {
  it("returns days in the lookback window with no post, oldest first", () => {
    const published = ["2026-12-27T08:25:00Z", "2026-12-25T08:25:00Z", "2026-12-24T08:30:00Z"]
    expect(findMissingDays(published, NOW, 3)).toEqual(["2026-12-26"])
  })

  it("does not count today before the daily run is due", () => {
    const early = Date.parse("2026-12-27T06:00:00Z")
    expect(findMissingDays(["2026-12-26T08:25:00Z"], early, 1)).toEqual([])
  })

  it("counts today once the run time has passed and nothing posted", () => {
    expect(findMissingDays(["2026-12-26T08:25:00Z"], NOW, 1)).toEqual(["2026-12-27"])
  })

  it("is empty when every day is covered, and ignores bad timestamps", () => {
    const published = ["2026-12-27T08:00:00Z", "2026-12-26T08:00:00Z", "2026-12-25T08:00:00Z", "garbage"]
    expect(findMissingDays(published, NOW, 3)).toEqual([])
  })
})

describe("backfillTimestamp", () => {
  it("dates the post at the usual run time on the missing day", () => {
    expect(backfillTimestamp("2026-12-26")).toBe("2026-12-26T08:25:00.000Z")
  })
})
