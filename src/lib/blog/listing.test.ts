import { describe, expect, it } from "vitest"
import { blogListingCanonical, filterPosts, paginate, pageWindow, parsePage } from "./listing"

const post = (n: number, extra: Partial<{ category: string; title: string; excerpt: string }> = {}) => ({
  _id: `p${n}`,
  title: extra.title ?? `Post ${n}`,
  excerpt: extra.excerpt ?? "",
  category: extra.category,
})

describe("filterPosts", () => {
  const posts = [
    post(1, { category: "taxes", title: "HRA without receipts" }),
    post(2, { category: "investing", title: "SIP basics", excerpt: "Start a systematic plan" }),
    post(3, { category: "taxes", title: "NPS tax benefit" }),
  ]

  it("returns everything with no filters", () => {
    expect(filterPosts(posts, {})).toHaveLength(3)
  })

  it("filters by category", () => {
    expect(filterPosts(posts, { category: "taxes" }).map((p) => p._id)).toEqual(["p1", "p3"])
  })

  it("searches title and excerpt case-insensitively", () => {
    expect(filterPosts(posts, { q: "  hra " }).map((p) => p._id)).toEqual(["p1"])
    expect(filterPosts(posts, { q: "SYSTEMATIC" }).map((p) => p._id)).toEqual(["p2"])
  })

  it("combines category and search", () => {
    expect(filterPosts(posts, { category: "taxes", q: "nps" }).map((p) => p._id)).toEqual(["p3"])
  })
})

describe("parsePage", () => {
  it("defaults to 1 for missing or junk input", () => {
    for (const raw of [undefined, "", "abc", "0", "-3", "1.5", "NaN"]) expect(parsePage(raw)).toBe(1)
  })

  it("reads a positive integer", () => {
    expect(parsePage("4")).toBe(4)
  })
})

describe("paginate", () => {
  const items = Array.from({ length: 30 }, (_, i) => i + 1)

  it("slices the requested page", () => {
    const r = paginate(items, 2, 12)
    expect(r.items).toEqual(items.slice(12, 24))
    expect(r).toMatchObject({ page: 2, totalPages: 3, total: 30, from: 13, to: 24 })
  })

  it("makes the last page short", () => {
    const r = paginate(items, 3, 12)
    expect(r.items).toHaveLength(6)
    expect(r).toMatchObject({ from: 25, to: 30 })
  })

  it("clamps an out-of-range page to the last page", () => {
    expect(paginate(items, 99, 12).page).toBe(3)
  })

  it("handles an empty list", () => {
    expect(paginate([], 1, 12)).toMatchObject({ items: [], page: 1, totalPages: 1, total: 0, from: 0, to: 0 })
  })
})

describe("pageWindow", () => {
  it("lists every page when there are few", () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it("collapses the middle with ellipses and keeps the ends", () => {
    expect(pageWindow(1, 16)).toEqual([1, 2, 3, "…", 16])
    expect(pageWindow(8, 16)).toEqual([1, "…", 7, 8, 9, "…", 16])
    expect(pageWindow(16, 16)).toEqual([1, "…", 14, 15, 16])
  })

  it("does not ellipsize a single hidden page", () => {
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })
})

describe("blogListingCanonical", () => {
  it("keeps the first page at /blog", () => {
    expect(blogListingCanonical({})).toEqual({ path: "/blog", noindex: false })
    expect(blogListingCanonical({ page: "1" })).toEqual({ path: "/blog", noindex: false })
  })
  it("gives older-posts pages their own canonical so crawlers reach older posts", () => {
    expect(blogListingCanonical({ page: "2" }).path).toBe("/blog?page=2")
    expect(blogListingCanonical({ page: "junk" }).path).toBe("/blog")
  })
  it("canonicalises category views to themselves", () => {
    expect(blogListingCanonical({ category: "investing", page: "3" }).path).toBe("/blog?category=investing&page=3")
  })
  it("folds search results into /blog and keeps them out of the index", () => {
    expect(blogListingCanonical({ q: "sip", page: "2" })).toEqual({ path: "/blog", noindex: true })
  })
})
