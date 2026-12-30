import { describe, expect, it } from "vitest"
import { fieldToInr, inrToField } from "./money-field"

const convert = (inr: number) => inr * 0.0105
const toInr = (n: number) => n / 0.0105
const same = (n: number) => n

describe("money fields", () => {
  it("saves a dollar amount as rupees", () => {
    expect(fieldToInr("100", toInr)).toBe(9523.81)
  })
  it("leaves rupees unchanged", () => {
    expect(fieldToInr("5400", same)).toBe(5400)
  })
  it("settles the exact amount when the prefill isn't edited", () => {
    const text = inrToField(5400.55, convert)
    expect(text).toBe("56.71")
    expect(fieldToInr(text, toInr, 5400.55, convert)).toBe(5400.55)
    expect(fieldToInr("50", toInr, 5400.55, convert)).toBe(4761.9)
  })
  it("reports an empty field as not a number", () => {
    expect(fieldToInr("", same)).toBeNaN()
  })
})
