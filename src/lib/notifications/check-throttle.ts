// Each check costs a server function call, so one browser asks at most this often,
// however many times the bell mounts, re-renders or is opened.
export const CHECK_INTERVAL_MS = 15 * 60 * 1000

const KEY = "finboom-notifications-checked"

type Store = Pick<Storage, "getItem" | "setItem">

// Used when localStorage is unavailable, so the limit still holds for this page.
const memory = new Map<string, string>()

/** True if a check may run now. Records the attempt, so a failing server is not retried early. */
export function claimCheck(userId: string, now: number = Date.now(), store?: Store): boolean {
  const key = `${KEY}:${userId}`
  let last: string | null = memory.get(key) ?? null
  try {
    last = (store ?? localStorage).getItem(key) ?? last
  } catch {
    // storage unavailable: rely on memory
  }
  const elapsed = now - Number(last ?? Number.NaN)
  // A negative gap means the clock moved back; let it run rather than block for long.
  if (elapsed >= 0 && elapsed < CHECK_INTERVAL_MS) return false
  memory.set(key, String(now))
  try {
    ;(store ?? localStorage).setItem(key, String(now))
  } catch {
    // storage unavailable: memory already holds it
  }
  return true
}
