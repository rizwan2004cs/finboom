"use client"

import { useEffect, useState } from "react"
import { Download, X } from "lucide-react"

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const DISMISS_KEY = "pwa-install-dismissed"
// Mirrors feature-tour.tsx. Kept as a literal so this component does not
// pull the whole tour bundle into the root layout just to read one flag.
const TOUR_SEEN_KEY = "finboom_tour_seen"

export function PwaInstallPopup() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // Already installed as PWA
    if (window.matchMedia("(display-mode: standalone)").matches) return
    // User already dismissed
    if (localStorage.getItem(DISMISS_KEY)) return

    let timer: ReturnType<typeof setTimeout> | undefined
    let observer: MutationObserver | undefined

    // A first-run user also gets the 12-step tour, and a blind timer put this
    // prompt on top of it: two dialogs before they have seen the product.
    // Wait until the tour is both finished and off-screen, then ask.
    const tourPending = () =>
      !localStorage.getItem(TOUR_SEEN_KEY) || !!document.querySelector("[data-tour-active]")

    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)

      // Small delay so page content settles first.
      const offer = () => {
        timer = setTimeout(() => setVisible(true), 2000)
      }

      if (!tourPending()) {
        offer()
        return
      }

      observer = new MutationObserver(() => {
        if (tourPending()) return
        observer?.disconnect()
        observer = undefined
        offer()
      })
      observer.observe(document.body, { childList: true, subtree: true })
    }

    window.addEventListener("beforeinstallprompt", handler)
    return () => {
      window.removeEventListener("beforeinstallprompt", handler)
      if (timer) clearTimeout(timer)
      observer?.disconnect()
    }
  }, [])

  const handleInstall = async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === "accepted") {
      localStorage.setItem(DISMISS_KEY, "installed")
    }
    setVisible(false)
    setDeferredPrompt(null)
  }

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, Date.now().toString())
    setVisible(false)
  }

  if (!visible) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-9998 animate-[fadeIn_0.2s_ease]"
        onClick={handleDismiss}
      />
      {/* Popup */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-9999 w-[calc(100%-2rem)] max-w-95 animate-[slideUp_0.3s_ease]">
        <div className="rounded-2xl bg-surface border border-black/5 dark:border-white/10 shadow-2xl shadow-black/20 p-5">
          {/* Close button */}
          <button
            onClick={handleDismiss}
            className="absolute top-3 right-3 p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4 text-ink-44" />
          </button>

          {/* Icon */}
          <div className="w-14 h-14 rounded-2xl bg-ink flex items-center justify-center mb-4 shadow-lg shadow-black/10 dark:shadow-white/10">
            <Download className="w-7 h-7 text-primary-foreground" strokeWidth={2} />
          </div>

          {/* Text */}
          <h3 className="text-[17px] font-semibold text-ink leading-tight mb-1">
            Add FinBoom to Home Screen
          </h3>
          <p className="text-[13px] text-ink-44 leading-relaxed mb-5">
            Install for instant access, offline support, and a native app experience. No app store needed.
          </p>

          {/* Buttons */}
          <div className="flex gap-3">
            <button
              onClick={handleDismiss}
              className="flex-1 py-2.5 rounded-xl text-[14px] font-medium text-ink-44 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              Not Now
            </button>
            <button
              onClick={handleInstall}
              className="flex-1 py-2.5 rounded-xl text-[14px] font-medium bg-ink text-primary-foreground hover:opacity-90 transition-colors shadow-md shadow-black/10 dark:shadow-white/10"
            >
              Install App
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
