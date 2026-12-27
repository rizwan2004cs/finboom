// The daily cron means "make sure each recent day has a post", not "post now".
// 26 Dec 2026 was missed and stayed missed; this finds such gaps so a later run
// can fill them.

const DAY_MS = 86_400_000
/** The daily run is scheduled for 08:00 UTC and publishes about 25 minutes later. */
const RUN_HOUR_UTC = 8
const POST_TIME_UTC = "08:25:00.000Z"

function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/**
 * UTC days in the last `lookbackDays` (today included, once its run is due)
 * that have no published post, oldest first.
 */
export function findMissingDays(publishedAt: string[], now: number, lookbackDays = 3): string[] {
  const covered = new Set<string>()
  for (const iso of publishedAt) {
    const t = Date.parse(iso)
    if (!Number.isNaN(t)) covered.add(dayKey(t))
  }

  const missing: string[] = []
  for (let back = lookbackDays - 1; back >= 0; back--) {
    const day = dayKey(now - back * DAY_MS)
    const isToday = back === 0
    if (isToday && new Date(now).getUTCHours() < RUN_HOUR_UTC) continue
    if (!covered.has(day)) missing.push(day)
  }
  return missing
}

/** Publish time for a backfilled day: the usual run time, so it sorts like a normal post. */
export function backfillTimestamp(day: string): string {
  return `${day}T${POST_TIME_UTC}`
}
