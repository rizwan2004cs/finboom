import { describe, expect, it } from "vitest"
import { firstGoodJson, type FastAttempt } from "./fast-json"

type Answer = { reply?: string; action?: string }
const usable = (v: Answer) => Boolean(v.reply)
const good = (v: Answer) => v.action !== "broken"
const says = (name: string, value: unknown, log: string[] = []): FastAttempt => ({
  name,
  run: async () => { log.push(name); return typeof value === "string" ? value : JSON.stringify(value) },
})
const fails = (name: string): FastAttempt => ({ name, run: async () => { throw new Error("429 busy") } })
const hangs = (name: string): FastAttempt => ({
  name,
  run: (signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("timeout")))),
})

describe("firstGoodJson", () => {
  it("stops at the first good answer", async () => {
    const log: string[] = []
    const r = await firstGoodJson<Answer>([says("a", { reply: "hi" }, log), says("b", { reply: "no" }, log)], usable, good)
    expect(r.model).toBe("a")
    expect(log).toEqual(["a"])
  })
  it("moves on from a busy model and from bad JSON", async () => {
    const r = await firstGoodJson<Answer>([fails("a"), says("b", "not json"), says("c", { reply: "hi" })], usable, good)
    expect(r.model).toBe("c")
  })
  it("prefers a complete answer but falls back to a usable one", async () => {
    const broken = says("a", { reply: "Opening", action: "broken" })
    expect((await firstGoodJson<Answer>([broken, says("b", { reply: "ok" })], usable, good)).model).toBe("b")
    expect((await firstGoodJson<Answer>([broken, fails("b")], usable, good)).model).toBe("a")
  })
  it("cuts off a model that hangs", async () => {
    const started = Date.now()
    const r = await firstGoodJson<Answer>([hangs("a"), says("b", { reply: "hi" })], usable, good, { attemptMs: 30 })
    expect(r.model).toBe("b")
    expect(Date.now() - started).toBeLessThan(1000)
  })
  it("reports every failure when nothing answers", async () => {
    await expect(firstGoodJson<Answer>([fails("a"), fails("b")], usable, good)).rejects.toThrow(/a: 429 busy \| b: 429 busy/)
  })
})
