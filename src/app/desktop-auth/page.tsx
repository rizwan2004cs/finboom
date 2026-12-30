import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { currentUser } from "@clerk/nextjs/server"
import { isChallenge, parsePort } from "@/lib/desktop/handoff"
import { HandoffButton } from "./handoff-button"

export const metadata: Metadata = { title: "Sign in to the desktop app", robots: { index: false, follow: false } }

export default async function DesktopAuthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const port = parsePort(params.port)
  const challenge = params.challenge
  const valid = port !== null && isChallenge(challenge)

  const user = valid ? await currentUser() : null
  const here = `/desktop-auth?port=${port}&challenge=${challenge}`
  const login = `/login?next=${encodeURIComponent(here)}`
  if (valid && !user) redirect(login)

  return (
    <main className="min-h-screen flex items-center justify-center bg-paper px-4">
      <div className="w-full max-w-[380px] text-center">
        <p className="text-3xl font-bold tracking-[-0.5px] text-ink mb-8">FinBoom</p>
        {valid && user ? (
          <>
            <h1 className="text-[20px] font-semibold text-ink">Sign in to the desktop app?</h1>
            <p className="mt-2 mb-6 text-[14px] text-ink-64">
              FinBoom on this computer will open as{" "}
              <strong className="font-semibold text-ink break-all">{user.primaryEmailAddress?.emailAddress ?? user.fullName ?? "you"}</strong>. Only continue
              if you just pressed sign in there.
            </p>
            <HandoffButton port={port} challenge={challenge} login={login} />
          </>
        ) : (
          <>
            <h1 className="text-[20px] font-semibold text-ink">This link isn&apos;t complete</h1>
            <p className="mt-2 text-[14px] text-ink-64">Open the FinBoom desktop app and press sign in again.</p>
          </>
        )}
      </div>
    </main>
  )
}
