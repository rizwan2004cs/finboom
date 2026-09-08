"use client"

import Link from "next/link"

export function BlogCategoryFilter({
  categories,
  labels,
  active,
  basePath = "/blog",
}: {
  categories: string[]
  labels: Record<string, string>
  active?: string
  basePath?: string
}) {
  if (categories.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2">
      <Link
        href={basePath}
        className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition duration-200 ${
          !active
            ? "bg-ink text-primary-foreground"
            : "bg-surface-sunken text-ink-64 hover:bg-ink-06"
        }`}
      >
        All
      </Link>
      {categories.map((cat) => (
        <Link
          key={cat}
          href={`${basePath}?category=${cat}`}
          className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition duration-200 ${
            active === cat
              ? "bg-ink text-primary-foreground"
              : "bg-surface-sunken text-ink-64 hover:bg-ink-06"
          }`}
        >
          {labels[cat] || cat}
        </Link>
      ))}
    </div>
  )
}
