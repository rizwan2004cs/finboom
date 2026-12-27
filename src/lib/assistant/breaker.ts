// Stops the assistant from looping on an action that keeps failing. After
// `maxFailures` consecutive failures of one action kind within `windowMs`, the
// caller tells the user to stop retrying and fix the cause. Same idea as Build
// Studio's Enzo tool circuit breaker (3 failures in 120s).

export type FailureBreaker = {
  /** Records a failure; returns true when this one trips the breaker. */
  recordFailure(kind: string, now?: number): boolean
  recordSuccess(kind: string): void
}

export function createFailureBreaker({
  windowMs = 120_000,
  maxFailures = 3,
}: { windowMs?: number; maxFailures?: number } = {}): FailureBreaker {
  const failures = new Map<string, number[]>()
  return {
    recordFailure(kind, now = Date.now()) {
      const recent = (failures.get(kind) ?? []).filter((t) => now - t <= windowMs)
      recent.push(now)
      failures.set(kind, recent)
      return recent.length >= maxFailures
    },
    recordSuccess(kind) {
      failures.delete(kind)
    },
  }
}
