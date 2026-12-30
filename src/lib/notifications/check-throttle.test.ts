import { describe, expect, it } from "vitest"
import { CHECK_INTERVAL_MS, claimCheck } from "./check-throttle"

function store() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const T = 1_800_000_000_000

describe("claimCheck", () => {
  it("allows one check per interval, however often it is asked", () => {
    const s = store()
    let ran = 0
    for (let i = 0; i < 1000; i++) if (claimCheck("a", T + i, s)) ran++
    expect(ran).toBe(1)
    expect(claimCheck("a", T + CHECK_INTERVAL_MS, s)).toBe(true)
  })
  it("tracks each user separately", () => {
    const s = store()
    expect(claimCheck("b", T, s)).toBe(true)
    expect(claimCheck("c", T, s)).toBe(true)
  })
  it("still limits when storage is blocked", () => {
    const blocked = { getItem: () => { throw new Error("no") }, setItem: () => { throw new Error("no") } }
    expect(claimCheck("d", T, blocked)).toBe(true)
    expect(claimCheck("d", T + 1, blocked)).toBe(false)
  })
})
