import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { pageWindow, type Paged } from "@/lib/blog/listing"

// Numbered pager for the blog index. Plain links, so it works without client
// JS and every page has a shareable URL. Category and search stay in the URL;
// only `page` changes.

function hrefFor(
  basePath: string,
  page: number,
  params: { category?: string; q?: string },
): string {
  const qs = new URLSearchParams()
  if (params.category) qs.set("category", params.category)
  if (params.q) qs.set("q", params.q)
  if (page > 1) qs.set("page", String(page))
  const s = qs.toString()
  return s ? `${basePath}?${s}` : basePath
}

const EDGE =
  "inline-flex min-h-10 items-center gap-1 rounded-xl border border-ink-12 px-3.5 text-sm font-medium transition duration-200"

export function BlogPagination({
  paged,
  basePath = "/blog",
  params,
  noun = "posts",
}: {
  paged: Pick<Paged<unknown>, "page" | "totalPages" | "total" | "from" | "to">
  basePath?: string
  params: { category?: string; q?: string }
  noun?: string
}) {
  const { page, totalPages, total, from, to } = paged
  if (totalPages <= 1) return null

  return (
    <nav aria-label="Pagination" className="mt-12 flex flex-col items-center gap-4">
      <ul className="flex flex-wrap items-center justify-center gap-1.5">
        <li>
          {page > 1 ? (
            <Link
              href={hrefFor(basePath, page - 1, params)}
              rel="prev"
              className={`${EDGE} text-ink hover:bg-ink-06`}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Previous
            </Link>
          ) : (
            <span aria-disabled="true" className={`${EDGE} cursor-not-allowed text-ink-26`}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Previous
            </span>
          )}
        </li>

        {pageWindow(page, totalPages).map((n, i) =>
          n === "…" ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-ink-44">
              …
            </li>
          ) : (
            <li key={n} className="hidden sm:block">
              <Link
                href={hrefFor(basePath, n, params)}
                aria-label={`Page ${n}`}
                aria-current={n === page ? "page" : undefined}
                className={`inline-flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-sm font-medium tabular-nums transition duration-200 ${
                  n === page ? "bg-ink text-primary-foreground" : "text-ink-64 hover:bg-ink-06"
                }`}
              >
                {n}
              </Link>
            </li>
          ),
        )}

        {/* Narrow screens: the number strip would wrap, so show position instead. */}
        <li className="px-2 text-sm tabular-nums text-ink-64 sm:hidden">
          {page} / {totalPages}
        </li>

        <li>
          {page < totalPages ? (
            <Link
              href={hrefFor(basePath, page + 1, params)}
              rel="next"
              className={`${EDGE} text-ink hover:bg-ink-06`}
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <span aria-disabled="true" className={`${EDGE} cursor-not-allowed text-ink-26`}>
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
        </li>
      </ul>
      <p className="label-mono">
        {from}–{to} of {total} {noun}
      </p>
    </nav>
  )
}
