// One place that reads, applies and announces the colour theme. The inline
// script in app/layout.tsx runs the same rule before first paint (it can't
// import this), so keep the two in step.

export type ThemePreference = "light" | "dark" | "system"

export const THEME_STORAGE_KEY = "theme"
export const THEME_EVENT = "finboom:theme"

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  return raw === "dark" || raw === "system" ? raw : "light"
}

export function resolveIsDark(pref: ThemePreference, systemPrefersDark: boolean): boolean {
  return pref === "dark" || (pref === "system" && systemPrefersDark)
}

export function readThemePreference(): ThemePreference {
  try {
    return parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return "light"
  }
}

export function applyTheme(pref: ThemePreference): void {
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches
  document.documentElement.classList.toggle("dark", resolveIsDark(pref, systemDark))
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref)
  } catch {
    // Private mode: the theme still applies for this page view.
  }
  window.dispatchEvent(new Event(THEME_EVENT))
}
