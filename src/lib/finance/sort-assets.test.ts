import { describe, expect, it } from "vitest"
import type { Asset } from "@/lib/types"
import { defaultSortDir, returnsPct, sortAssets } from "./sort-assets"

const asset = (name: string, current: number, invested: number): Asset => ({
  id: name, user_id: "u", profile_id: "p", name, asset_class: "stocks",
  current_value: current, invested_value: invested, currency: "INR", created_at: "", updated_at: "",
})

// Swiggy lost 37%, L&T gained 7.3%, Bharat Petroleum lost 11%, Zero has nothing invested.
const swiggy = asset("Swiggy", 1038, 1650)
const lt = asset("L&T", 4187, 3902.4)
const bpcl = asset("Bharat Petroleum", 293.3, 330.2)
const zero = asset("Zero cost", 500, 0)
const all = [swiggy, lt, bpcl, zero]
const names = (list: Asset[]) => list.map((a) => a.name)

describe("sortAssets", () => {
  it("sorts by current value, biggest first by default direction", () => {
    expect(names(sortAssets(all, "value", "desc"))).toEqual(["L&T", "Swiggy", "Zero cost", "Bharat Petroleum"])
    expect(names(sortAssets(all, "value", "asc"))).toEqual(["Bharat Petroleum", "Zero cost", "Swiggy", "L&T"])
  })
  it("sorts by invested amount", () => {
    expect(names(sortAssets(all, "invested", "desc"))).toEqual(["L&T", "Swiggy", "Bharat Petroleum", "Zero cost"])
  })
  it("sorts by returns in rupees, losers last when descending", () => {
    expect(names(sortAssets(all, "returns", "desc"))).toEqual(["Zero cost", "L&T", "Bharat Petroleum", "Swiggy"])
  })
  it("sorts by returns percent and always puts holdings with no invested amount last", () => {
    expect(names(sortAssets(all, "returns_pct", "desc"))).toEqual(["L&T", "Bharat Petroleum", "Swiggy", "Zero cost"])
    expect(names(sortAssets(all, "returns_pct", "asc"))).toEqual(["Swiggy", "Bharat Petroleum", "L&T", "Zero cost"])
  })
  it("sorts names A to Z ignoring case", () => {
    expect(names(sortAssets([asset("zeta", 1, 1), asset("Alpha", 1, 1), asset("beta", 1, 1)], "name", "asc"))).toEqual(["Alpha", "beta", "zeta"])
  })
  it("keeps the original order for ties and does not change the input", () => {
    const a = asset("A", 100, 50), b = asset("B", 100, 50)
    const input = [a, b]
    expect(names(sortAssets(input, "value", "desc"))).toEqual(["A", "B"])
    expect(names(sortAssets(input, "value", "asc"))).toEqual(["A", "B"])
    expect(input).toEqual([a, b])
  })
  it("treats text numbers from the database as numbers", () => {
    const a = { ...asset("A", 0, 0), current_value: "900" as unknown as number }
    const b = { ...asset("B", 0, 0), current_value: "1000" as unknown as number }
    expect(names(sortAssets([a, b], "value", "desc"))).toEqual(["B", "A"])
  })
})

describe("helpers", () => {
  it("computes return percent and null without an invested amount", () => {
    expect(returnsPct(lt)).toBeCloseTo(7.29, 1)
    expect(returnsPct(zero)).toBeNull()
  })
  it("defaults to A to Z for names and biggest first for money", () => {
    expect(defaultSortDir("name")).toBe("asc")
    expect(defaultSortDir("value")).toBe("desc")
  })
})
