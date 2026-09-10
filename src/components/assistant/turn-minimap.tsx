"use client"

import { useCallback, useEffect, useRef, useState } from "react"

// Conversation minimap: a column of ticks on the inside edge of the chat
// panel, one per turn you sent, that jumps back to it.
//
// Adapted rather than copied from the pattern it is modelled on, because two
// of that version's properties do not survive this product:
//
//  - It is hover-only, so the affordance is invisible and there is no touch
//    equivalent. Here the ticks are always drawn, and a tap on a tick jumps
//    straight to the turn. Hover only adds the labels.
//  - It sits in a page-width gutter. This panel is 400px on desktop and full
//    width on mobile, so the rail is pinned to the visible transcript box (a
//    sibling of the scroller, not a child of it, or it would scroll away with
//    the content) and the label flyout overlays, closing on selection.
//
// Below three turns it renders nothing: a minimap over a two-line exchange is
// furniture with no job, and short exchanges are the common case here.

type Turn = { id: string; text: string }

const MIN_TURNS = 3

export function TurnMinimap({
  scrollRef,
  turns,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>
  turns: Turn[]
}) {
  const [active, setActive] = useState<string>("")
  const [open, setOpen] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const jumpTo = useCallback(
    (id: string) => {
      const root = scrollRef.current
      const el = root?.querySelector<HTMLElement>(`[data-turn-id="${CSS.escape(id)}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: "smooth", block: "start" })
      setActive(id)
      setOpen(false)
    },
    [scrollRef]
  )

  // Highlight the turn nearest the top of the visible transcript. Observed
  // against the scroll container, not the viewport, because the panel scrolls
  // internally.
  useEffect(() => {
    const root = scrollRef.current
    if (!root || turns.length < MIN_TURNS) return

    const nodes = turns
      .map((t) => root.querySelector<HTMLElement>(`[data-turn-id="${CSS.escape(t.id)}"]`))
      .filter((n): n is HTMLElement => n !== null)
    if (nodes.length === 0) return

    const io = new IntersectionObserver(
      () => {
        // Recompute from live positions on any crossing rather than trusting
        // a single entry: between turns no element sits inside a narrow band,
        // which is what leaves this kind of highlight stuck on the first item.
        const top = root.getBoundingClientRect().top + 24
        let current = nodes[0].dataset.turnId ?? ""
        for (const n of nodes) {
          if (n.getBoundingClientRect().top <= top) current = n.dataset.turnId ?? current
          else break
        }
        setActive((prev) => (prev === current ? prev : current))
      },
      { root, threshold: [0, 1] }
    )
    nodes.forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [scrollRef, turns])

  useEffect(() => () => clearTimeout(closeTimer.current), [])

  if (turns.length < MIN_TURNS) return null

  // Hover opens the labels; a short close delay keeps the flyout alive while
  // the pointer travels from a tick onto the list.
  const hoverOpen = () => {
    clearTimeout(closeTimer.current)
    setOpen(true)
  }
  const hoverClose = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 160)
  }

  return (
    <div
      className="absolute right-1 top-1/2 -translate-y-1/2 z-10"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") hoverOpen()
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") hoverClose()
      }}
    >
      <div className="flex flex-col items-end gap-1.5 py-1">
        {turns.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => jumpTo(t.id)}
            aria-label={`Jump to: ${t.text.slice(0, 60)}`}
            className={`h-0.5 rounded-full transition-[width,background-color] duration-150 ease-out ${
              active === t.id ? "w-4 bg-ink" : "w-2.5 bg-ink-26 hover:bg-ink-44"
            }`}
          />
        ))}
      </div>

      {open && (
        <div
          className="absolute right-full top-1/2 -translate-y-1/2 mr-2 w-72 max-h-72 overflow-y-auto no-scrollbar overlay-panel"
          role="listbox"
          aria-label="Your messages"
        >
          <p className="label-mono px-3 pt-2.5 pb-1.5">Your messages</p>
          <div className="ruled-list border-t border-ink-12">
            {turns.map((t) => (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={active === t.id}
                onClick={() => jumpTo(t.id)}
                className={`ruled-row block w-full text-left px-3 py-2 text-[13px] leading-snug line-clamp-2 ${
                  active === t.id ? "text-ink font-medium" : "text-ink-64"
                }`}
                title={t.text}
              >
                {t.text}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
