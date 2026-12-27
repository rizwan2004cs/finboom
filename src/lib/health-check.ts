// Liveness + dependency check behind /api/health. Kept free of Next and Supabase imports so it can be
// tested directly: the route passes in the real database probe.

export type HealthReport = {
  status: "ok" | "degraded"
  checks: { app: "ok"; database: "ok" | "down" }
  timestamp: string
}

/** Resolves true when the probe succeeds, false if it throws or takes longer than timeoutMs. */
export async function probe(run: () => Promise<boolean>, timeoutMs = 4000): Promise<boolean> {
  try {
    return await Promise.race([
      run(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
    ])
  } catch {
    return false
  }
}

export async function buildHealthReport(
  databaseProbe: () => Promise<boolean>,
  now: Date = new Date(),
  timeoutMs = 4000,
): Promise<{ httpStatus: 200 | 503; body: HealthReport }> {
  const databaseOk = await probe(databaseProbe, timeoutMs)
  return {
    httpStatus: databaseOk ? 200 : 503,
    body: {
      status: databaseOk ? "ok" : "degraded",
      checks: { app: "ok", database: databaseOk ? "ok" : "down" },
      timestamp: now.toISOString(),
    },
  }
}
