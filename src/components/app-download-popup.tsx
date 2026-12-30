"use client"

import { useEffect, useState } from "react"
import { Download, X } from "lucide-react"
import { APP_DOWNLOAD_URL } from "@/lib/site"

const DISMISS_KEY = "app-download-dismissed"
// Mirrors feature-tour.tsx. Kept as a literal so this component does not
// pull the whole tour bundle into the root layout just to read one flag.
const TOUR_SEEN_KEY = "finboom_tour_seen"

/** Offers the Android app once, on Android phones only, in place of the browser's own install prompt. */
export function AppDownloadPopup() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // Stop the browser offering the web version alongside the real app.
    const suppress = (e: Event) => e.preventDefault()
    window.addEventListener("beforeinstallprompt", suppress)

    let timer: ReturnType<typeof setTimeout> | undefined
    let observer: MutationObserver | undefined

    if (/Android/i.test(navigator.userAgent) && !localStorage.getItem(DISMISS_KEY)) {
      // Never on top of the first-run tour: wait until it is finished and off-screen.
      // Signed-out pages have no tour, so they only wait for the page to settle.
      const tourPending = () =>
        !!document.querySelector("[data-tour-active]") ||
        (location.pathname.startsWith("/dashboard") && !localStorage.getItem(TOUR_SEEN_KEY))
      const offer = () => {
        timer = setTimeout(() => setVisible(true), 2000)
      }

      if (!tourPending()) {
        offer()
      } else {
        observer = new MutationObserver(() => {
          if (tourPending()) return
          observer?.disconnect()
          observer = undefined
          offer()
        })
        observer.observe(document.body, { childList: true, subtree: true })
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", suppress)
      if (timer) clearTimeout(timer)
      observer?.disconnect()
    }
  }, [])

  const close = () => {
    localStorage.setItem(DISMISS_KEY, Date.now().toString())
    setVisible(false)
  }

  if (!visible) return null

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-9998 animate-[fadeIn_0.2s_ease]" onClick={close} />
      <div
        role="dialog"
        aria-labelledby="app-download-title"
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-9999 w-[calc(100%-2rem)] max-w-95 animate-[slideUp_0.3s_ease]"
      >
        <div className="rounded-2xl bg-surface border border-black/5 dark:border-white/10 shadow-2xl shadow-black/20 p-5">
          <button
            onClick={close}
            className="absolute top-3 right-3 p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4 text-ink-44" />
          </button>
          <h3 id="app-download-title" className="text-[17px] font-semibold text-ink leading-tight mb-1 pr-6">
            Get the FinBoom app
          </h3>
          <p className="text-[13px] text-ink-64 leading-relaxed mb-5">
            The Android app works offline and uses the same account. About 68 MB. Android will ask you to allow the install.
          </p>
          <div className="flex gap-3">
            <button
              onClick={close}
              className="flex-1 py-2.5 rounded-xl text-[14px] font-medium text-ink-64 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              Not now
            </button>
            <a
              href={APP_DOWNLOAD_URL}
              onClick={close}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-[14px] font-medium bg-ink text-primary-foreground hover:opacity-90 transition"
            >
              <Download className="w-4 h-4" /> Download
            </a>
          </div>
        </div>
      </div>
    </>
  )
}
