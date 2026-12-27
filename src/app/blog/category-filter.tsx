"use client"

import Link from "next/link"

/** Category tabs: one baseline rule, one active marker. Picking a category
 *  keeps the current search (`q`) and restarts at page 1. */
export function BlogCategoryFilter({
  categories,
  labels,
  active,
  q,
  basePath = "/blog",
}: {
  categories: string[]
  labels: Record<string, string>
  active?: string
  q?: string
  basePath?: string
}) {
  if (categories.length === 0) return null

  function href(category?: string) {
    const qs = new URLSearchParams()
    if (category) qs.set("category", category)
    if (q) qs.set("q", q)
    const s = qs.toString()
    return s ? `${basePath}?${s}` : basePath
  }

  const tab = (isActive: boolean) =>
    `-mb-px inline-flex min-h-11 items-center border-b-2 text-sm font-medium transition-colors duration-200 ${
      isActive
        ? "border-ink text-ink"
        : "border-transparent text-ink-64 hover:text-ink"
    }`

  return (
    <nav aria-label="Categories" className="flex flex-wrap gap-x-5 border-b border-ink-12">
      <Link href={href()} aria-current={!active ? "page" : undefined} className={tab(!active)}>
        All
      </Link>
      {categories.map((cat) => (
        <Link
          key={cat}
          href={href(cat)}
          aria-current={active === cat ? "page" : undefined}
          className={tab(active === cat)}
        >
          {labels[cat] || cat}
        </Link>
      ))}
    </nav>
  )
}
