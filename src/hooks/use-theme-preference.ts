"use client"

import { useCallback, useSyncExternalStore } from "react"
import {
  applyTheme,
  readThemePreference,
  THEME_EVENT,
  type ThemePreference,
} from "@/lib/theme"

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(THEME_EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

/** The saved theme preference, kept in sync across every component (and tab)
 *  that shows or changes it. Renders "light" on the server and corrects after
 *  hydration. */
export function useThemePreference(): [ThemePreference, (next: ThemePreference) => void] {
  const pref = useSyncExternalStore(subscribe, readThemePreference, () => "light" as const)
  const setPref = useCallback((next: ThemePreference) => applyTheme(next), [])
  return [pref, setPref]
}
