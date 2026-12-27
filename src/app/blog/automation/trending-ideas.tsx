"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

type Group = { category: string; label: string; ideas: string[] }

function toTitle(idea: string) {
  const t = idea.trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export function TrendingIdeas() {
  const router = useRouter()
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [queued, setQueued] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/admin/blog-automation/suggestions")
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Could not load suggestions.")
      setGroups(data.groups)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load suggestions.")
    } finally {
      setLoading(false)
    }
  }

  async function queue(idea: string) {
    setError(null)
    try {
      const res = await fetch("/api/admin/blog-automation/topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: toTitle(idea) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to queue topic.")
      setQueued((q) => new Set(q).add(idea))
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to queue topic.")
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={load}
        disabled={loading}
        className="rounded-lg border border-ink-12 px-4 py-2.5 text-[15px] font-medium text-ink transition duration-200 hover:bg-ink-06 disabled:opacity-50"
      >
        {loading ? "Finding ideas..." : groups ? "Refresh ideas" : "Suggest trending topics"}
      </button>
      {error && <p className="mt-3 text-sm text-loss">{error}</p>}
      {groups && (
        <div className="mt-5 space-y-5">
          {groups.map((g) => (
            <div key={g.category}>
              <h3 className="label-mono !text-ink-64">{g.label}</h3>
              <ul className="mt-2 divide-y divide-ink-12 border-y border-ink-12">
                {g.ideas.map((idea) => (
                  <li key={idea} className="flex items-center justify-between gap-3 py-2 text-[15px] text-ink">
                    <span>{toTitle(idea)}</span>
                    <button
                      type="button"
                      onClick={() => queue(idea)}
                      disabled={queued.has(idea)}
                      className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-medium text-accent hover:opacity-80 disabled:text-ink-44"
                    >
                      {queued.has(idea) ? "Queued" : "Queue"}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
