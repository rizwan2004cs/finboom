// Filtering and paging for the blog index, shared by the public /blog page and
// the in-app /dashboard/blog page so both list posts the same way.

export const BLOG_PAGE_SIZE = 12

type Filterable = { title: string; excerpt?: string; category?: string }

export function filterPosts<T extends Filterable>(
  posts: T[],
  { category, q }: { category?: string; q?: string },
): T[] {
  const query = q?.trim().toLowerCase() ?? ""
  return posts.filter(
    (p) =>
      (!category || p.category === category) &&
      (!query ||
        p.title.toLowerCase().includes(query) ||
        (p.excerpt ?? "").toLowerCase().includes(query)),
  )
}

/** `?page=` as a positive integer; anything else is page 1. */
export function parsePage(raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) return 1
  const n = Number(raw)
  return n >= 1 ? n : 1
}

export type Paged<T> = {
  items: T[]
  page: number
  totalPages: number
  total: number
  /** 1-based position of the first and last item shown (0 when empty). */
  from: number
  to: number
}

export function paginate<T>(items: T[], page: number, pageSize = BLOG_PAGE_SIZE): Paged<T> {
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, page), totalPages)
  const start = (current - 1) * pageSize
  const slice = items.slice(start, start + pageSize)
  return {
    items: slice,
    page: current,
    totalPages,
    total,
    from: slice.length ? start + 1 : 0,
    to: start + slice.length,
  }
}

/** Page numbers to render: first, last, and the current page's neighbours,
 *  with "…" standing in for a gap of two or more pages. */
export function pageWindow(current: number, total: number): Array<number | "…"> {
  const keep = new Set<number>([1, total, current - 1, current, current + 1])
  if (current <= 2) [1, 2, 3].forEach((n) => keep.add(n))
  if (current >= total - 1) [total - 2, total - 1, total].forEach((n) => keep.add(n))
  const sorted = [...keep].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b)

  const out: Array<number | "…"> = []
  for (const n of sorted) {
    const prev = out[out.length - 1]
    if (typeof prev === "number") {
      if (n - prev === 2) out.push(prev + 1)
      else if (n - prev > 2) out.push("…")
    }
    out.push(n)
  }
  return out
}

/**
 * Canonical path for a blog listing view. Older-posts pages and category views are distinct pages
 * that lead crawlers to older posts, so they canonicalise to themselves. Free-text search results
 * are not worth indexing and fold into /blog.
 */
export function blogListingCanonical(params: { category?: string; q?: string; page?: string }): {
  path: string
  noindex: boolean
} {
  if (params.q?.trim()) return { path: "/blog", noindex: true }
  const page = parsePage(params.page)
  const qs = new URLSearchParams()
  if (params.category) qs.set("category", params.category)
  if (page > 1) qs.set("page", String(page))
  const query = qs.toString()
  return { path: query ? `/blog?${query}` : "/blog", noindex: false }
}
