import { describe, expect, it } from "vitest"
import { CHANGELOG, groupByDate } from "./changelog"

describe("public changelog data", () => {
  it("is newest first with valid ISO dates and kinds", () => {
    const dates = CHANGELOG.map((e) => e.date)
    expect(dates).toEqual([...dates].sort().reverse())
    for (const e of CHANGELOG) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(["new", "improved", "fixed"]).toContain(e.kind)
      expect(e.text.trim().length).toBeGreaterThan(0)
    }
  })

  it("keeps entries short and free of internals", () => {
    for (const e of CHANGELOG) {
      expect(e.text.length).toBeLessThanOrEqual(140)
      expect(e.text).not.toMatch(/supabase|clerk|sanity|vercel|cron|api\/|\.tsx?\b|commit|PR #/i)
    }
  })
})

describe("groupByDate", () => {
  it("groups consecutive entries sharing a date, preserving order", () => {
    const g = groupByDate([
      { date: "2026-12-27", kind: "new", text: "a" },
      { date: "2026-12-27", kind: "fixed", text: "b" },
      { date: "2026-12-20", kind: "improved", text: "c" },
    ])
    expect(g.map((x) => [x.date, x.entries.length])).toEqual([
      ["2026-12-27", 2],
      ["2026-12-20", 1],
    ])
  })
})
