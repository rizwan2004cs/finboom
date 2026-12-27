import { describe, expect, it } from "vitest"
import { parseThemePreference, resolveIsDark } from "./theme"

describe("parseThemePreference", () => {
  it("keeps the three valid values and falls back to light", () => {
    expect(parseThemePreference("dark")).toBe("dark")
    expect(parseThemePreference("system")).toBe("system")
    expect(parseThemePreference("light")).toBe("light")
    for (const raw of [null, undefined, "", "auto", "DARK"]) expect(parseThemePreference(raw)).toBe("light")
  })
})

describe("resolveIsDark", () => {
  it("follows the OS only in system mode", () => {
    expect(resolveIsDark("system", true)).toBe(true)
    expect(resolveIsDark("system", false)).toBe(false)
    expect(resolveIsDark("dark", false)).toBe(true)
    expect(resolveIsDark("light", true)).toBe(false)
  })
})
