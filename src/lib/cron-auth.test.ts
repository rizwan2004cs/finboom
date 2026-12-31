import { describe, expect, it } from "vitest"
import { isCronRequest } from "./cron-auth"

const request = (authorization?: string) =>
  new Request("https://example.test/api/cron/x", { headers: authorization ? { authorization } : {} })

describe("isCronRequest", () => {
  it("accepts only the matching secret", () => {
    expect(isCronRequest(request("Bearer s3cret"), "s3cret")).toBe(true)
    expect(isCronRequest(request("Bearer wrong"), "s3cret")).toBe(false)
    expect(isCronRequest(request(), "s3cret")).toBe(false)
  })

  it("stays closed when no secret is configured", () => {
    expect(isCronRequest(request(), "")).toBe(false)
    expect(isCronRequest(request("Bearer "), "")).toBe(false)
    expect(isCronRequest(request("Bearer undefined"), "")).toBe(false)
  })
})
