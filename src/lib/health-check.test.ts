import { describe, expect, it } from "vitest"
import { buildHealthReport, probe } from "./health-check"

const NOW = new Date("2026-12-28T00:00:00Z")

describe("probe", () => {
  it("is true when the check passes", async () => {
    expect(await probe(async () => true)).toBe(true)
  })
  it("is false when the check throws", async () => {
    expect(await probe(async () => { throw new Error("boom") })).toBe(false)
  })
  it("is false when the check hangs past the timeout", async () => {
    expect(await probe(() => new Promise<boolean>(() => {}), 20)).toBe(false)
  })
})

describe("buildHealthReport", () => {
  it("returns 200 and ok when the database answers", async () => {
    const r = await buildHealthReport(async () => true, NOW)
    expect(r.httpStatus).toBe(200)
    expect(r.body).toEqual({ status: "ok", checks: { app: "ok", database: "ok" }, timestamp: NOW.toISOString() })
  })
  it("returns 503 and degraded when the database is down", async () => {
    const r = await buildHealthReport(async () => false, NOW)
    expect(r.httpStatus).toBe(503)
    expect(r.body.status).toBe("degraded")
    expect(r.body.checks.database).toBe("down")
  })
})
