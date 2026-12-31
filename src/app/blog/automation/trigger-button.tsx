"use client"

import { useState } from "react"
import Link from "@/components/hover-link"
import { useRouter } from "next/navigation"

type TriggerState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "done"; title: string }
  | { phase: "error"; message: string }

// API errors can be multi-KB JSON dumps; show a readable summary instead.
function summarizeError(raw: string): string {
  // These carry the reasons an admin needs to act on - keep them.
  if (raw.startsWith("All AI providers failed") || raw.startsWith("Not published:")) {
    return raw.length > 400 ? `${raw.slice(0, 400)}...` : raw
  }
  const quotaHit = /429|quota|RESOURCE_EXHAUSTED/i.test(raw)
  if (quotaHit) {
    return "The AI model hit its rate limit. Wait a minute and try again - if it persists, the free-tier quota for today may be used up."
  }
  const firstSentence = raw.split(/[.\n]/, 1)[0]?.trim() || "Failed to write a draft."
  return firstSentence.length > 180 ? `${firstSentence.slice(0, 180)}...` : firstSentence
}

export function TriggerButton({ draftWaiting }: { draftWaiting: boolean }) {
  const router = useRouter()
  const [state, setState] = useState<TriggerState>({ phase: "idle" })

  async function trigger() {
    if (state.phase === "running") return
    setState({ phase: "running" })
    try {
      const res = await fetch("/api/admin/blog-automation/trigger", { method: "POST" })
      const data = await res.json()

      if (!res.ok) {
        setState({ phase: "error", message: summarizeError(data.error || "Failed to write a draft.") })
        return
      }

      if (data.skipped) {
        setState({ phase: "error", message: data.reason })
        return
      }
      setState({ phase: "done", title: data.title })
      router.refresh()
    } catch {
      setState({ phase: "error", message: "Network error - the run may still be in progress." })
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        onClick={trigger}
        disabled={state.phase === "running" || draftWaiting}
        className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-ink px-5 py-2.5 text-[15px] font-medium text-primary-foreground transition duration-200 hover:opacity-85 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {state.phase === "running" ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Writing... (about a minute)
          </>
        ) : (
          "Write a draft"
        )}
      </button>

      {draftWaiting && state.phase === "idle" && (
        <p className="text-sm text-ink-64">Publish or discard the waiting draft first.</p>
      )}

      {state.phase === "done" && (
        <p className="text-sm text-ink">
          Draft ready: <span className="font-semibold">{state.title}</span>
          {" - "}
          <Link href="/blog/automation/draft" className="text-accent hover:opacity-80">
            review it
          </Link>
        </p>
      )}

      {state.phase === "error" && (
        <p className="text-sm text-loss">{state.message}</p>
      )}
    </div>
  )
}
