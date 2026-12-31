import { readdirSync } from "node:fs"
import { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import vercelConfig from "../../../../vercel.json"

const routes = readdirSync(__dirname, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)

// Fails the test if a route does any work before checking the secret.
const network = vi.fn(() => Promise.reject(new Error("network used")))

afterEach(() => vi.unstubAllGlobals())

describe.each(routes)("/api/cron/%s", (name) => {
  it.each([
    ["no secret is configured", "", undefined],
    ["the caller sends none", "s3cret", undefined],
    ["the caller sends the wrong one", "s3cret", "Bearer nope"],
  ])("does nothing when %s", async (_why, secret, authorization) => {
    vi.stubEnv("CRON_SECRET", secret)
    vi.stubGlobal("fetch", network)
    const { GET } = await import(`./${name}/route.ts`)
    const response = await GET(new NextRequest(`https://example.test/api/cron/${name}`, { headers: authorization ? { authorization } : {} }))
    expect(response.status).toBe(401)
    expect(network).not.toHaveBeenCalled()
    vi.unstubAllEnvs()
  })
})

it("covers every scheduled job", () => {
  for (const { path } of vercelConfig.crons) expect(routes).toContain(path.replace("/api/cron/", ""))
})
