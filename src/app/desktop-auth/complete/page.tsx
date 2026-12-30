"use client"

import { useEffect, useRef, useState } from "react"
import { useAuth, useSignIn } from "@clerk/nextjs"

// The desktop app opens this with a one-time ticket after the browser hand-off.
export default function DesktopAuthComplete() {
  const { isLoaded, isSignedIn } = useAuth()
  const { signIn } = useSignIn()
  const started = useRef(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!isLoaded || !signIn || started.current) return
    started.current = true
    const ticket = new URLSearchParams(window.location.hash.slice(1)).get("ticket")
    window.history.replaceState(null, "", window.location.pathname)
    const finish = async () => {
      if (!isSignedIn) {
        if (!ticket) return setFailed(true)
        const { error } = await signIn.ticket({ ticket })
        if (error) return setFailed(true)
        const done = await signIn.finalize()
        if (done.error) return setFailed(true)
      }
      window.location.replace("/dashboard")
    }
    finish().catch(() => setFailed(true))
  }, [isLoaded, isSignedIn, signIn])

  return (
    <main className="min-h-screen flex items-center justify-center bg-paper px-4 text-center">
      {failed ? (
        <div>
          <p className="text-[15px] text-ink mb-4">That sign-in expired before it finished.</p>
          <a href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-ink text-primary-foreground text-[14px] font-semibold">Try again</a>
        </div>
      ) : (
        <p className="text-[15px] text-ink-64" role="status">Signing you in…</p>
      )}
    </main>
  )
}
