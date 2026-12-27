"use client"

import { useEffect, useState } from "react"
import { useUser } from "@/hooks/use-auth"
import { isFinalClaimResult, type ClaimResult } from "@/lib/legacy-claim"

const FLAG = (id: string) => `finboom_legacy_claim_v1_${id}`
// Never block the app for long: offline or a slow server falls through to the app.
const MAX_WAIT_MS = 6000

/**
 * Runs once per person, before the profile is created. If they have data from
 * before the login move, it is re-attached to their new account by verified
 * email, so they never see an empty app. Does nothing for everyone else.
 */
export function LegacyClaimGate({ children }: { children: React.ReactNode }) {
  const { user } = useUser()
  const userId = user?.id
  const [doneFor, setDoneFor] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const finish = () => {
      if (!cancelled) setDoneFor(userId)
    }

    if (localStorage.getItem(FLAG(userId))) {
      finish()
      return
    }

    const timer = setTimeout(finish, MAX_WAIT_MS)
    fetch("/api/account/claim-legacy", { method: "POST" })
      .then(async (res) => {
        if (!res.ok) return
        const result = (await res.json()) as ClaimResult
        if (isFinalClaimResult(result)) localStorage.setItem(FLAG(userId), "1")
      })
      .catch(() => {
        // Offline or server error: try again on the next load.
      })
      .finally(() => {
        clearTimeout(timer)
        finish()
      })

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [userId])

  if (userId && doneFor !== userId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-64">
        Setting up your account…
      </div>
    )
  }
  return <>{children}</>
}
