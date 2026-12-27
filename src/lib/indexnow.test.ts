import { describe, it, expect, vi } from "vitest"
import { pingIndexNow, INDEXNOW_KEY } from "./indexnow"

describe("pingIndexNow", () => {
  it("posts host, key, keyLocation and absolute URLs", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ status: 200 })
    const r = await pingIndexNow(["/blog/a", "https://example.com/blog/b"], {
      fetchImpl,
      siteUrl: "https://example.com/",
      force: true,
    })
    expect(r).toEqual({ sent: true, status: 200 })
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body)
    expect(body.host).toBe("example.com")
    expect(body.key).toBe(INDEXNOW_KEY)
    expect(body.keyLocation).toBe(`https://example.com/${INDEXNOW_KEY}.txt`)
    expect(body.urlList).toEqual(["https://example.com/blog/a", "https://example.com/blog/b"])
  })

  it("drops URLs from other hosts and sends nothing if none are left", async () => {
    const fetchImpl = vi.fn()
    const r = await pingIndexNow(["https://other.com/x"], { fetchImpl, siteUrl: "https://example.com", force: true })
    expect(r).toEqual({ sent: false })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it("does nothing outside a production deployment", async () => {
    const fetchImpl = vi.fn()
    const r = await pingIndexNow(["/blog/a"], { fetchImpl, siteUrl: "https://example.com" })
    expect(r).toEqual({ sent: false })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it("never throws when the network fails", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("down"))
    const r = await pingIndexNow(["/blog/a"], { fetchImpl, siteUrl: "https://example.com", force: true })
    expect(r).toEqual({ sent: false })
  })
})
