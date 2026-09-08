import type { ReactNode } from "react"

// Heading ids must exist in the server-rendered HTML.
//
// The contents rail previously assigned them from a client effect, which
// hydration then discarded: every heading ended up with an empty id, so the
// anchors went nowhere and the active-section highlight could never match.
// Rendering the id with the heading fixes both, and makes the anchors work
// with JavaScript disabled.
//
// Both the heading renderer and the rail derive the id from the same text
// through this function, so they always agree.

export function headingSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 60) || "section"
  )
}

/** Flattens Portable Text children (strings, arrays, elements) to plain text. */
export function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return ""
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join("")
  if (typeof node === "object" && "props" in node) {
    return nodeText((node as { props?: { children?: ReactNode } }).props?.children)
  }
  return ""
}
