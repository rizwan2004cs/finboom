import { describe, expect, it } from "vitest"
import nextConfig from "../../../next.config"
import { RETIRED_POSTS } from "./retired-posts"

describe("RETIRED_POSTS", () => {
  it("never forwards to another retired article", () => {
    for (const target of Object.values(RETIRED_POSTS)) expect(RETIRED_POSTS).not.toHaveProperty(target)
  })

  it("is served as permanent redirects on the public and in-app blog", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? []
    const rules = Array.isArray(redirects) ? redirects : []
    for (const [from, to] of Object.entries(RETIRED_POSTS)) {
      for (const base of ["/blog", "/dashboard/blog"]) {
        expect(rules).toContainEqual({ source: `${base}/${from}`, destination: `${base}/${to}`, permanent: true })
      }
    }
  })
})
