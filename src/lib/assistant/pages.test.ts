import { describe, expect, it } from "vitest"
import { ASSISTANT_PAGES, isAssistantPagePath } from "./pages"
import { validateAction } from "./actions"

describe("assistant page catalogue", () => {
  it("lists unique dashboard paths", () => {
    const paths = ASSISTANT_PAGES.map((p) => p.path)
    expect(new Set(paths).size).toBe(paths.length)
    for (const p of paths) expect(p.startsWith("/dashboard")).toBe(true)
  })

  it("only accepts catalogued paths", () => {
    expect(isAssistantPagePath("/dashboard/parties")).toBe(true)
    expect(isAssistantPagePath("/dashboard/nope")).toBe(false)
    expect(isAssistantPagePath("https://evil.example")).toBe(false)
    expect(isAssistantPagePath("//evil.example")).toBe(false)
    expect(isAssistantPagePath("/api/account")).toBe(false)
  })
})

describe("validateAction navigate", () => {
  it("accepts a catalogued path", () => {
    const a = validateAction({ kind: "navigate", path: "/dashboard/goals", summary: "Opening Goals" })
    expect(a).toMatchObject({ kind: "navigate", path: "/dashboard/goals" })
  })

  it("rejects unknown, external or missing paths and a missing summary", () => {
    expect(validateAction({ kind: "navigate", path: "/dashboard/x", summary: "s" })).toBeNull()
    expect(validateAction({ kind: "navigate", path: "https://a.b", summary: "s" })).toBeNull()
    expect(validateAction({ kind: "navigate", summary: "s" })).toBeNull()
    expect(validateAction({ kind: "navigate", path: "/dashboard", summary: "" })).toBeNull()
  })
})
