"use client"

import { useSyncExternalStore } from "react"
import { Moon, Sun } from "lucide-react"
import { Tooltip } from "@/components/tooltip"
import { useThemePreference } from "@/hooks/use-theme-preference"
import { resolveIsDark } from "@/lib/theme"

function subscribeToSystemTheme(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)")
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

/** Light/dark switch for the top bar. It always sets an explicit choice; the
 *  "system" option lives in Settings → Appearance. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const [pref, setPref] = useThemePreference()
  const systemDark = useSyncExternalStore(
    subscribeToSystemTheme,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  )
  const isDark = resolveIsDark(pref, systemDark)
  const label = isDark ? "Switch to light theme" : "Switch to dark theme"

  return (
    <Tooltip label={label} side="bottom">
      <button
        type="button"
        onClick={() => setPref(isDark ? "light" : "dark")}
        aria-label={label}
        className={`flex p-2 rounded-lg hover:bg-ink-06 transition duration-200 ${className}`}
      >
        {isDark ? (
          <Sun className="w-[18px] h-[18px] text-ink-44" strokeWidth={1.5} />
        ) : (
          <Moon className="w-[18px] h-[18px] text-ink-44" strokeWidth={1.5} />
        )}
      </button>
    </Tooltip>
  )
}
