import { describe, expect, it } from "vitest"
import {
  applyScales,
  normalizeTranscript,
  pickBestAlternative,
  scoreTranscript,
  wordsToDigits,
} from "./normalize"

// Accuracy is the whole point of this module, so the cases below are phrasings
// a browser recogniser actually returns for Indian speech, not invented ones.

describe("wordsToDigits", () => {
  it("converts English cardinals", () => {
    expect(wordsToDigits("spent fifty on tea")).toBe("spent 50 on tea")
  })

  it("converts Hindi cardinals in Hinglish sentences", () => {
    expect(wordsToDigits("chai pe das rupay kharch kiye")).toBe("chai pe 10 rupay kharch kiye")
  })

  it("accepts the alternate spellings recognisers emit", () => {
    expect(wordsToDigits("dus")).toBe("10")
    expect(wordsToDigits("paanch")).toBe("5")
    expect(wordsToDigits("chaar")).toBe("4")
  })

  it("leaves ordinary words alone", () => {
    expect(wordsToDigits("groceries and petrol")).toBe("groceries and petrol")
  })
})

describe("applyScales", () => {
  it("scales thousand, lakh and crore", () => {
    expect(applyScales("10 hazaar")).toBe("10000")
    expect(applyScales("2 lakh")).toBe("200000")
    expect(applyScales("1 crore")).toBe("10000000")
    expect(applyScales("5 k")).toBe("5000")
  })

  it("handles fractional prefixes that have no English equivalent", () => {
    expect(applyScales("dedh lakh")).toBe("150000")
    expect(applyScales("dhai hazaar")).toBe("2500")
    expect(applyScales("sava lakh")).toBe("125000")
  })

  it("treats sau as additive, the way Hindi does", () => {
    // "do sau pachas" reaches here already digitised as "2 sau 50".
    expect(applyScales("2 sau 50")).toBe("250")
  })

  it("scales a bare hundred", () => {
    expect(applyScales("3 sau")).toBe("300")
  })
})

describe("normalizeTranscript", () => {
  it("handles the canonical example from the feature brief", () => {
    expect(normalizeTranscript("spent 10 rupees on tea")).toBe("spent 10 rupees on tea")
  })

  it("handles the Hinglish form of the same sentence", () => {
    expect(normalizeTranscript("chai pe das rupay kharch kiye")).toBe(
      "chai pe 10 rupees kharch kiye"
    )
  })

  it("resolves compound Indian amounts end to end", () => {
    expect(normalizeTranscript("das hazaar rupay rent")).toBe("10000 rupees rent")
    expect(normalizeTranscript("dedh lakh ka investment")).toBe("150000 ka investment")
  })

  it("normalises every rupee spelling to one token", () => {
    expect(normalizeTranscript("500 rs groceries")).toBe("500 rupees groceries")
    expect(normalizeTranscript("500 INR groceries")).toBe("500 rupees groceries")
    expect(normalizeTranscript("500 ₹ groceries")).toBe("500 rupees groceries")
  })

  it("strips filler without touching content", () => {
    expect(normalizeTranscript("um spent 200 uh on food")).toBe("spent 200 on food")
  })

  it("rejoins digits the recogniser split with a comma", () => {
    expect(normalizeTranscript("10 , 000 rupees")).toBe("10000 rupees")
  })

  it("returns empty for empty input", () => {
    expect(normalizeTranscript("")).toBe("")
    expect(normalizeTranscript("   ")).toBe("")
  })

  it("leaves a sentence with no numbers intact", () => {
    expect(normalizeTranscript("how much did I spend on food this month")).toBe(
      "how much did I spend on food this month"
    )
  })
})

describe("scoreTranscript", () => {
  it("prefers an alternative that carries an amount", () => {
    expect(scoreTranscript("spent 250 on groceries")).toBeGreaterThan(
      scoreTranscript("spent some on groceries")
    )
  })

  it("rewards a known category word", () => {
    const vocab = ["groceries", "petrol"]
    expect(scoreTranscript("250 on groceries", vocab)).toBeGreaterThan(
      scoreTranscript("250 on blargh", vocab)
    )
  })

  it("penalises a clipped one-word fragment", () => {
    expect(scoreTranscript("groceries")).toBeLessThan(scoreTranscript("250 on groceries"))
  })

  it("scores empty input below everything", () => {
    expect(scoreTranscript("")).toBe(-1)
  })
})

describe("pickBestAlternative", () => {
  it("picks the alternative with a usable amount over the recogniser's first guess", () => {
    const best = pickBestAlternative([
      "spent turn rupees on tea",
      "spent 10 rupees on tea",
    ])
    expect(best).toBe("spent 10 rupees on tea")
  })

  it("normalises whichever alternative it picks", () => {
    expect(pickBestAlternative(["das hazaar rupay rent"])).toBe("10000 rupees rent")
  })

  it("uses vocabulary to break a tie", () => {
    const best = pickBestAlternative(
      ["200 on grocery's", "200 on groceries"],
      ["groceries"]
    )
    expect(best).toBe("200 on groceries")
  })

  it("returns empty when there is nothing to pick", () => {
    expect(pickBestAlternative([])).toBe("")
  })
})
