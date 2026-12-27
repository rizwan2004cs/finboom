// "Is the daily blog automation still posting?" The cron can fail or never
// fire and nothing on the site shows it (26 Dec 2026 went missing that way),
// so the admin page compares the newest auto post's age against this limit.

/** One missed daily run is ~48h between posts; 36h catches it with margin. */
export const STALE_AFTER_HOURS = 36

export function hoursSince(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return null
  return Math.floor((now - t) / 3_600_000)
}

export function isPostingStale(iso: string | null | undefined, now = Date.now()): boolean {
  const h = hoursSince(iso, now)
  return h === null || h > STALE_AFTER_HOURS
}
