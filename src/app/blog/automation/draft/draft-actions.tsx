"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "@/components/hover-link"

type State =
  | { phase: "idle" }
  | { phase: "publishing" | "discarding" }
  | { phase: "published"; slug: string; emails: number; problem?: string }
  | { phase: "error"; message: string }

export function DraftActions({ id, rev, blocked }: { id: string; rev: string; blocked: boolean }) {
  const router = useRouter()
  const [state, setState] = useState<State>({ phase: "idle" })
  const busy = state.phase === "publishing" || state.phase === "discarding"

  async function send(method: "POST" | "DELETE") {
    const question =
      method === "POST"
        ? "Publish this article now? It goes live and subscribers are notified."
        : "Discard this draft? It is deleted and its topic is skipped."
    if (busy || !window.confirm(question)) return

    setState({ phase: method === "POST" ? "publishing" : "discarding" })
    try {
      const res = await fetch("/api/admin/blog-automation/draft", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, rev }),
      })
      const data = await res.json()
      if (!res.ok) {
        setState({ phase: "error", message: data.error || "Something went wrong. Reload the page." })
      } else if (method === "DELETE") {
        router.push("/blog/automation")
      } else {
        setState({
          phase: "published",
          slug: data.slug,
          emails: data.notification?.emailsSent ?? 0,
          problem: data.notification?.skipped,
        })
      }
    } catch {
      setState({ phase: "error", message: "Network error. Reload the page to see whether it went through." })
    }
  }

  if (state.phase === "published") {
    return (
      <p role="status" className="py-2 text-[15px] text-ink">
        Published, {state.emails} {state.emails === 1 ? "email" : "emails"} sent.{" "}
        <Link href={`/blog/${state.slug}`} className="text-accent hover:opacity-80">
          Open the article
        </Link>
        {state.problem && <span className="block text-sm text-loss">Subscribers were not notified: {state.problem}</span>}
      </p>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        onClick={() => send("POST")}
        disabled={busy || blocked}
        className="rounded-xl bg-ink px-5 py-2.5 text-[15px] font-medium text-primary-foreground transition duration-200 hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {state.phase === "publishing" ? "Publishing..." : "Publish"}
      </button>
      <button
        onClick={() => send("DELETE")}
        disabled={busy}
        className="rounded-xl border border-ink-12 px-4 py-2.5 text-[15px] font-medium text-ink transition duration-200 hover:bg-ink-06 disabled:opacity-50"
      >
        {state.phase === "discarding" ? "Discarding..." : "Discard"}
      </button>
      {state.phase === "error" && (
        <p role="alert" className="text-sm text-loss">
          {state.message}
        </p>
      )}
    </div>
  )
}
