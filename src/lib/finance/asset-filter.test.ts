import { describe, expect, it } from "vitest"
import { countByClass, matchesClasses, toggleClass } from "./asset-filter"

describe("asset class filter", () => {
  it("adds and removes classes, leaving the input alone", () => {
    const start = ["stocks"]
    expect(toggleClass(start, "mutual_funds")).toEqual(["stocks", "mutual_funds"])
    expect(toggleClass(["stocks", "mutual_funds"], "stocks")).toEqual(["mutual_funds"])
    expect(start).toEqual(["stocks"])
  })
  it("treats an empty selection as every class", () => {
    expect(matchesClasses([], "gold")).toBe(true)
    expect(matchesClasses(["stocks", "mutual_funds"], "mutual_funds")).toBe(true)
    expect(matchesClasses(["stocks", "mutual_funds"], "gold")).toBe(false)
  })
  it("counts holdings per class", () => {
    expect(countByClass([{ asset_class: "stocks" }, { asset_class: "stocks" }, { asset_class: "gold" }])).toEqual({ stocks: 2, gold: 1 })
    expect(countByClass([])).toEqual({})
  })
})
