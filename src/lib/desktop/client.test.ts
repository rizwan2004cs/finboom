import { describe, expect, it } from "vitest"
import { afterSignIn } from "./client"

describe("afterSignIn", () => {
  it("only allows the desktop hand-off", () => {
    expect(afterSignIn(`?next=${encodeURIComponent("/desktop-auth?port=5000&challenge=a")}`)).toBe("/desktop-auth?port=5000&challenge=a")
    for (const bad of ["", "?next=https://evil.com", "?next=//evil.com", "?next=/dashboard/x", "?next=/desktop-auth.evil.com"])
      expect(afterSignIn(bad)).toBe("/dashboard")
  })
})
