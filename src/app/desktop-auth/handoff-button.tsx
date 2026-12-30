"use client"

import { useState } from "react"
import { useClerk } from "@clerk/nextjs"

export function HandoffButton({ port, challenge, login }: { port: number; challenge: string; login: string }) {
  const { signOut } = useClerk()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/desktop/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      window.location.assign(`http://127.0.0.1:${port}/callback?code=${encodeURIComponent(data.code)}`)
    } catch {
      setError("That didn't work. Check your connection and try again.")
      setBusy(false)
    }
  }

  return (
    <>
      <button
        onClick={open}
        disabled={busy}
        className="w-full py-3 rounded-xl bg-ink text-primary-foreground text-[15px] font-semibold hover:opacity-90 transition disabled:opacity-60"
      >
        {busy ? "Opening FinBoom…" : "Continue to the app"}
      </button>
      {error && <p role="alert" className="mt-3 text-[13px] text-loss">{error}</p>}
      <button onClick={() => signOut({ redirectUrl: login })} className="mt-5 text-[13px] text-ink-64 hover:text-ink hover:underline underline-offset-4">
        Use a different account
      </button>
    </>
  )
}
