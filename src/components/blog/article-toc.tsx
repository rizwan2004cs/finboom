"use client"

import { useEffect, useState } from "react"

// Reading furniture for long articles: a contents list and a progress bar.
//
// This is deliberately the simplest thing that works, after richer versions
// failed in ways worth recording so they are not reintroduced:
//
//  - Heading ids assigned from a client effect were discarded by hydration,
//    so anchors went nowhere. Ids are now rendered server-side (lib/blog/slug).
//  - A `scroll` listener never fired on this page at all (verified:
//    window.scrollY advances while listeners on window and document receive
//    nothing), which pinned the progress bar at 0%.
//  - A requestAnimationFrame loop that cached offsets measured a half
//    laid-out article, and its callback-in-a-ref pattern is invalid under the
//    React Compiler, so it ran the first render's closure forever.
//  - A `position: fixed` rail placed by viewport maths collided with the text
//    inside the dashboard shell, where the article is not centred.
//
// So: no scroll events, no rAF loop, no measurement, no fixed positioning.
// The list sits in normal flow, and the bar is a CSS scroll-driven animation
// with no JavaScript behind it.

export type TocItem = { id: string; text: string; level: 2 | 3 }

/**
 * Progress bar driven entirely by CSS `animation-timeline: scroll()`.
 * Where that is unsupported the bar stays at zero width, which is invisible
 * rather than wrong.
 */
export function ReadingProgress() {
  return (
    // A hairline track sits under the fill so the bar reads as a progress
    // indicator even at 0%, where the fill alone is invisible.
    <div
      className="read-progress-track"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        top: 0,
        zIndex: 60,
        height: 3,
        background: "var(--ink-12)",
        pointerEvents: "none",
      }}
      aria-hidden="true"
    >
      <div
        className="read-progress"
        style={{ height: "100%", width: "100%", background: "var(--accent)" }}
      />
    </div>
  )
}

export function ArticleToc({
  targetId = "article-body",
  variant = "inline",
}: {
  targetId?: string
  /**
   * "rail" renders the sticky desktop column. It is placed by the page's own
   * flex layout, never by viewport maths: an earlier `position: fixed` rail
   * computed its own left edge and collided with the text inside the
   * dashboard shell, where the article is not centred.
   */
  variant?: "inline" | "rail"
}) {
  const [items, setItems] = useState<TocItem[]>([])
  const [active, setActive] = useState("")
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    let io: IntersectionObserver | undefined

    // The article is server-rendered, so it may not be committed on the first
    // pass during hydration. Retry briefly rather than giving up silently.
    const attach = () => {
      const root = document.getElementById(targetId)
      if (!root || cancelled) return false

      const heads = [...root.querySelectorAll("h2, h3")].filter(
        (h): h is HTMLElement => h instanceof HTMLElement && !!h.id
      )
      if (heads.length === 0) return false

      setItems(
        heads.map((h) => ({
          id: h.id,
          text: h.textContent?.trim() ?? "",
          level: h.tagName === "H3" ? 3 : 2,
        }))
      )
      setActive(heads[0].id)

      // The active section is the last heading whose top has passed the
      // reading line. Recomputed from live positions whenever any heading
      // crosses the viewport edge.
      //
      // An earlier version only set the active id while a heading sat inside
      // a narrow band, so between headings nothing matched and the highlight
      // stayed pinned on the first section forever.
      const pick = () => {
        const line = 140
        let current = heads[0].id
        for (const h of heads) {
          if (h.getBoundingClientRect().top <= line) current = h.id
          else break
        }
        setActive((prev) => (prev === current ? prev : current))
      }

      // IntersectionObserver reports intersection changes directly, so unlike
      // a scroll listener it does not depend on scroll events being delivered.
      io = new IntersectionObserver(pick, { threshold: [0, 1] })
      heads.forEach((h) => io?.observe(h))
      return true
    }

    if (attach()) {
      return () => {
        cancelled = true
        io?.disconnect()
      }
    }

    let tries = 0
    const t = window.setInterval(() => {
      if (attach() || ++tries > 40) window.clearInterval(t)
    }, 100)
    return () => {
      cancelled = true
      window.clearInterval(t)
      io?.disconnect()
    }
  }, [targetId])

  if (items.length < 3) return null

  const sections = items.filter((i) => i.level === 2).length

  if (variant === "rail") {
    return (
      <nav aria-label="On this page" className="sticky top-24">
        <p className="label-mono mb-3">On this page</p>
        <ul className="border-l border-ink-12">
          {items.map((i) => (
            <li key={i.id}>
              <a
                href={`#${i.id}`}
                aria-current={active === i.id ? "location" : undefined}
                className={`block border-l-2 -ml-px py-1.5 text-[13px] leading-snug transition-colors ${
                  i.level === 3 ? "pl-6" : "pl-3"
                } ${
                  active === i.id
                    ? "border-accent text-ink font-medium"
                    : "border-transparent text-ink-44 hover:text-ink hover:border-ink-26"
                }`}
              >
                {i.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    )
  }

  return (
    <nav
      aria-label="On this page"
      className="mt-8 mb-2 rounded-xl border border-ink-12 bg-surface-sunken overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="label-mono">
          On this page · {sections} section{sections === 1 ? "" : "s"}
        </span>
        <svg
          className={`w-4 h-4 text-ink-44 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <ul className="px-4 pb-4">
          {items.map((i) => (
            <li key={i.id}>
              <a
                href={`#${i.id}`}
                onClick={() => setOpen(false)}
                aria-current={active === i.id ? "location" : undefined}
                className={`block py-1.5 text-[14px] leading-snug transition-colors hover:text-ink ${
                  i.level === 3 ? "pl-4" : ""
                } ${active === i.id ? "text-accent font-medium" : "text-ink-64"}`}
              >
                {i.text}
              </a>
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
