"use client"

import { useState } from "react"
import Link from "@/components/hover-link"
import type { Suggestions } from "@/lib/blog/corrections"

type Row = Suggestions["suggestions"][number] & { text: string; selected: boolean }
type State =
  | { phase: "idle" | "loading" }
  | { phase: "ready" | "saving"; rev: string; rows: Row[]; manual: string[] }
  | { phase: "saved"; changed: number }

async function call<T>(method: "POST" | "PUT", body: object): Promise<T> {
  const res = await fetch("/api/admin/blog-automation/corrections", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error || "Something went wrong. Reload the page.")
  return data
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong.")

export function ArticleCorrections({ slug, title }: { slug: string; title: string }) {
  const [state, setState] = useState<State>({ phase: "idle" })
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setError(null)
    setState({ phase: "loading" })
    try {
      const { rev, suggestions, manual } = await call<Suggestions>("POST", { slug })
      const rows = suggestions.map((s) => ({ ...s, text: s.after ?? s.before, selected: s.after !== null }))
      setState({ phase: "ready", rev, rows, manual })
    } catch (err) {
      setError(messageOf(err))
      setState({ phase: "idle" })
    }
  }

  async function publish() {
    if (state.phase !== "ready") return
    const changes = state.rows.filter((row) => row.selected).map(({ id, before, text }) => ({ id, before, after: text }))
    if (!window.confirm(`Publish ${changes.length} ${changes.length === 1 ? "correction" : "corrections"} to the live article?`)) return
    setError(null)
    setState({ ...state, phase: "saving" })
    try {
      const { changed } = await call<{ changed: number }>("PUT", { slug, rev: state.rev, changes })
      setState({ phase: "saved", changed })
    } catch (err) {
      setError(messageOf(err))
      setState({ ...state, phase: "ready" })
    }
  }

  const update = (id: string, change: Partial<Row>) =>
    setState((prev) =>
      prev.phase === "ready" ? { ...prev, rows: prev.rows.map((row) => (row.id === id ? { ...row, ...change } : row)) } : prev
    )

  const open = state.phase === "ready" || state.phase === "saving"
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/blog/${slug}`} className="text-[15px] font-medium text-ink hover:text-accent">
          {title}
        </Link>
        {(state.phase === "idle" || state.phase === "loading") && (
          <button
            onClick={load}
            disabled={state.phase === "loading"}
            className="rounded-xl border border-ink-12 px-4 py-2 text-sm font-medium text-ink transition duration-200 hover:bg-ink-06 disabled:opacity-50"
          >
            {state.phase === "loading" ? "Writing fixes..." : "Suggest fixes"}
          </button>
        )}
        {state.phase === "saved" && (
          <p role="status" className="text-sm text-ink-64">
            {state.changed} {state.changed === 1 ? "correction" : "corrections"} published
          </p>
        )}
      </div>

      {open && (
        <div className="mt-4 space-y-6">
          {state.manual.map((reason) => (
            <p key={reason} className="text-sm text-ink">
              <span className="font-medium">Fix by hand:</span> {reason}
            </p>
          ))}
          {state.rows.map((row) => (
            <div key={row.id}>
              <label className="flex items-start gap-3 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={(e) => update(row.id, { selected: e.target.checked })}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                />
                {row.reasons.join(" ")}
              </label>
              <p className="mt-2 text-sm leading-relaxed text-ink-64">{row.before}</p>
              <textarea
                aria-label="Corrected text"
                value={row.text}
                onChange={(e) => update(row.id, { text: e.target.value, selected: true })}
                rows={Math.min(10, Math.ceil(row.text.length / 75) + 1)}
                className="mt-2 w-full rounded-lg border border-ink-12 bg-transparent px-3 py-2 text-sm leading-relaxed text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              {row.after === null && <p className="mt-1 text-sm text-loss">No safe suggestion. Edit the text yourself.</p>}
            </div>
          ))}
          <button
            onClick={publish}
            disabled={state.phase === "saving" || !state.rows.some((row) => row.selected)}
            className="rounded-xl bg-ink px-5 py-2.5 text-[15px] font-medium text-primary-foreground transition duration-200 hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {state.phase === "saving" ? "Publishing..." : "Publish corrections"}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-loss">{error}</p>}
    </div>
  )
}
