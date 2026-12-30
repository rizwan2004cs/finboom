import { describe, expect, it } from "vitest"
import { claimsDone } from "./claims"

describe("claimsDone", () => {
  it.each([
    "Got it, I've recorded your ₹50,000 salary. Should I credit this to HDFC?",
    "I\u2019ve noted that you lent ₹500 to Ravi yesterday.",
    "I have added the expense.",
    "Opening Parties.",
  ])("flags: %s", (reply) => expect(claimsDone(reply)).toBe(true))
  it.each([
    "How much did you spend on groceries?",
    "Which account should I use?",
    "You spent ₹4,200 on food this month.",
    "Should I add ₹20 for tea?",
    "Your budget is set to ₹8,000.",
  ])("allows: %s", (reply) => expect(claimsDone(reply)).toBe(false))
})
