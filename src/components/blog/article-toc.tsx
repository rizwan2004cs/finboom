"use client"

import { useEffect, useRef, useState } from "react"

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
// So: no scroll events, no rAF loop, no measurement. The list sits in normal
// flow, the bar is a CSS scroll-driven animation with no JavaScript behind it,
// and the section marker is pinned to the viewport's right edge by CSS alone,
// narrow enough to stay inside the page gutter.

export type TocItem = { id: string; text: string; level: 2 | 3 }

/**
 * Progress bar driven entirely by CSS `animation-timeline: scroll()`.
 * Where that is unsupported the bar stays at zero width, which is invisible
 * rather than wrong.
 */
export function ReadingProgress() {
  return (
    // Fill only: no track, so nothing sits across the top of the page at 0%.
    <div
      className="read-progress-track"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        top: 0,
        zIndex: 60,
        height: 3,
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
  /** "marker" is the small pill on the right edge that opens the section list. */
  variant?: "inline" | "marker"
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

  if (variant === "marker") return <SectionMarker items={items} active={active} />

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

/** One line per section, the current one darker. Hover, focus or tap opens the list. */
function SectionMarker({ items, active }: { items: TocItem[]; active: string }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const sections = items.filter((i) => i.level === 2)
  if (sections.length < 2) return null
  // Inside a sub-heading, the section it belongs to is the current one.
  const at = items.findIndex((i) => i.id === active)
  const current = items.slice(0, at + 1).findLast((i) => i.level === 2)?.id ?? sections[0].id

  return (
    <nav
      ref={root}
      aria-label="Article sections"
      className="fixed right-0.5 sm:right-3 top-1/2 -translate-y-1/2 z-40 flex items-center print:hidden"
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      {open && (
        <div className="absolute right-full top-1/2 -translate-y-1/2 pr-2">
          <ul className="w-72 max-w-[calc(100vw-56px)] max-h-[60vh] overflow-y-auto rounded-xl border border-ink-12 bg-surface p-1.5 shadow-[var(--shadow-overlay)]">
            {sections.map((i) => (
              <li key={i.id}>
                <a
                  href={`#${i.id}`}
                  title={i.text}
                  onClick={() => setOpen(false)}
                  aria-current={current === i.id ? "location" : undefined}
                  className={`block truncate rounded-lg px-3 py-2.5 text-[14px] transition-colors hover:bg-ink-06 ${
                    current === i.id ? "bg-ink-06 font-medium text-ink" : "text-ink-64"
                  }`}
                >
                  {i.text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        aria-label="Jump to a section"
        aria-expanded={open}
        // A mouse has already opened it by hovering, so only touch and keyboard toggle.
        onClick={(e) => setOpen((v) => ((e.nativeEvent as PointerEvent).pointerType === "mouse" ? true : !v))}
        className="relative flex flex-col items-center gap-[5px] rounded-full border border-ink-12 bg-surface px-[3px] sm:px-1.5 py-2.5 before:absolute before:-inset-x-3 before:-inset-y-2 before:content-['']"
      >
        {sections.map((i) => (
          <span
            key={i.id}
            aria-hidden="true"
            className={`h-0.5 rounded-full transition-all duration-200 motion-reduce:transition-none ${
              current === i.id ? "w-3.5 sm:w-4 bg-ink" : "w-2.5 sm:w-3 bg-ink-26"
            }`}
          />
        ))}
      </button>
    </nav>
  )
}
