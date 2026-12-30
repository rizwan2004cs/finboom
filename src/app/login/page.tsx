"use client"

import { SignIn, SignUp, useClerk } from "@clerk/nextjs"
import { useState } from "react"
import Link from "@/components/hover-link"
import { afterSignIn, isDesktopApp } from "@/lib/desktop/client"

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin")
  const { loaded } = useClerk()
  // Read only once Clerk has loaded, which is always after hydration.
  const redirectTo = loaded ? afterSignIn(window.location.search) : "/dashboard"
  const desktop = loaded && isDesktopApp()

  const clerkAppearance = {
    elements: {
      rootBox: "w-full !max-w-[360px] mx-auto",
      cardBox: "shadow-none w-full",
      card: "clerk-glass-card !rounded-3xl !shadow-none w-full !border-0 !bg-transparent !p-6",
      headerTitle: "!text-ink dark:!text-white !font-semibold !text-lg",
      headerSubtitle: "!text-ink-44 !text-sm",
      socialButtonsBlockButton:
        "!rounded-xl !bg-surface dark:!bg-white/[0.08] !border !border-black/[0.06] dark:!border-white/[0.1] ! !shadow-sm hover:!shadow-md !transition hover:!scale-[1.02] hover:!bg-surface dark:hover:!bg-white/[0.12] !h-11",
      socialButtonsBlockButtonText: "!text-ink dark:!text-white !font-medium !text-sm",
      dividerLine: "!bg-black/[0.08] dark:!bg-white/[0.1]",
      dividerText: "!text-ink-44 !text-xs",
      formFieldLabel: "!text-ink !font-medium !text-sm",
      formFieldInput:
        "!rounded-xl !bg-surface dark:!bg-white/[0.06] !border !border-black/[0.08] dark:!border-white/[0.1] ! !text-ink dark:!text-white placeholder:!text-ink-44/60 focus:!ring-2 focus:!ring-black/[0.08] dark:focus:!ring-white/[0.15] focus:!border-transparent !transition !shadow-sm !h-11 !text-sm",
      formButtonPrimary:
        "!rounded-xl !bg-ink dark:!bg-surface !text-primary-foreground dark:!text-ink !font-semibold !shadow-lg hover:!shadow-xl !transition hover:!scale-[1.02] active:!scale-[0.98] !h-11 !text-sm",
      footer: "hidden",
      alternativeMethods: "hidden",
      logoBox: "hidden",
      internal: "!font-[var(--font-sans)]",
    },
    layout: {
      socialButtonsPlacement: "top" as const,
      logoPlacement: "none" as const,
    },
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-paper px-4">
      <div className="w-full max-w-[380px]">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="text-3xl font-bold tracking-[-0.5px] text-ink">
            FinBoom
          </Link>
          <p className="mt-2 text-ink-44 text-sm">
            {mode === "signin" ? "Sign in to track your wealth" : "Create your account"}
          </p>
        </div>

        {/* Clerk component */}
        <div className="flex justify-center relative">
          {/* Skeleton loader: shown while Clerk loads */}
          {!loaded && (
            <div className="w-full clerk-glass-card rounded-3xl p-8 animate-pulse">
              <div className="flex flex-col items-center gap-4">
                <div className="w-full h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06]" />
                <div className="flex items-center gap-3 w-full my-1">
                  <div className="flex-1 h-px bg-black/[0.06] dark:bg-white/[0.06]" />
                  <div className="h-3 w-6 rounded bg-black/[0.04] dark:bg-white/[0.04]" />
                  <div className="flex-1 h-px bg-black/[0.06] dark:bg-white/[0.06]" />
                </div>
                <div className="w-full h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06]" />
                <div className="w-full h-12 rounded-2xl bg-black/[0.08] dark:bg-white/[0.08]" />
              </div>
            </div>
          )}
          {/* Clerk form: rendered once loaded */}
          {desktop && (
            // The desktop app catches this link and opens the browser (see lib/desktop/handoff.ts).
            <a
              href="/desktop-auth/start"
              className="w-full max-w-[360px] py-3 rounded-xl bg-ink text-primary-foreground text-[15px] font-semibold text-center hover:opacity-90 transition"
            >
              Sign in with your browser
            </a>
          )}
          {loaded && !desktop && (mode === "signin" ? (
            <SignIn
              routing="hash"
              forceRedirectUrl={redirectTo}
              appearance={clerkAppearance}
            />
          ) : (
            <SignUp
              routing="hash"
              forceRedirectUrl={redirectTo}
              appearance={clerkAppearance}
            />
          ))}
        </div>

        {/* Toggle sign in / sign up: always visible */}
        <p className={`text-[13px] text-ink-44 text-center mt-6 ${desktop ? "hidden" : ""}`}>
          {mode === "signin" ? "Don\u2019t have an account?" : "Already have an account?"}{" "}
          <button
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="text-ink font-semibold hover:underline transition-colors"
          >
            {mode === "signin" ? "Sign up" : "Sign in"}
          </button>
        </p>

        <p className="text-[10px] text-ink-44/50 text-center mt-4">
          By signing in, you agree to our terms of use and privacy policy.
        </p>
      </div>
    </div>
  )
}
