// Speech transcript normalisation for Indian and Hinglish phrasing.
//
// Browser speech recognition is trained mostly on Western English, and the
// two things it handles worst are exactly the two things this product needs:
// Indian number scales ("das hazaar", "dedh lakh") and rupee phrasing. It
// will happily return "10 hazaar rupay kharch kiye", which the model then has
// to guess at.
//
// Normalising on the client is the cheapest accuracy win available: it costs
// no network round trip, runs in well under a millisecond, and hands the model
// an unambiguous amount. Everything here is a pure string transform so it can
// be tested directly.

/** Hindi and Hinglish cardinals that appear in everyday money talk. */
const WORD_NUMBERS: Record<string, number> = {
  // English, because recognisers often spell small numbers out.
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
  // Hindi / Hinglish, including the spellings recognisers actually emit.
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5,
  chah: 6, chhe: 6, saat: 7, aath: 8, nau: 9,
  das: 10, dus: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14,
  pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20,
  bis: 20, tees: 30, tis: 30, chalis: 40, chalees: 40, pachas: 50,
  pachaas: 50, sattar: 70, assi: 80, nabbe: 90,
}

/** Fractional prefixes that modify the scale word that follows. */
const FRACTION_PREFIX: Record<string, number> = {
  dedh: 1.5, derh: 1.5, dhai: 2.5, dhaai: 2.5, sava: 1.25, sawa: 1.25,
  paune: 0.75, pone: 0.75, adha: 0.5, aadha: 0.5, half: 0.5,
}

/** Scale words, largest first so "lakh" is consumed before "k". */
const SCALES: Array<[string, number]> = [
  ["(?:crore|karod|karor|cr)", 10_000_000],
  ["(?:lakh|lac|lakhs|lakhon)", 100_000],
  ["(?:hazaar|hazar|hajar|thousand|k)", 1_000],
  ["(?:sau|hundred)", 100],
]

/** Every way a recogniser writes rupees, collapsed to one token. */
const CURRENCY_SOURCE = "(?:\\b(?:rupay|rupaye|rupaya|rupees|rupee|rs|inr)\\b\\.?|₹)"

/** Filler the recogniser transcribes but the model should not read. */
const FILLER = /\b(?:um+|uh+|hmm+|erm+|matlab|yaani)\b/gi

function scaleValue(word: string): number | null {
  const w = word.toLowerCase()
  if (/^(?:crore|karod|karor|cr)$/.test(w)) return 10_000_000
  if (/^(?:lakh|lac|lakhs|lakhon)$/.test(w)) return 100_000
  if (/^(?:hazaar|hazar|hajar|thousand|k)$/.test(w)) return 1_000
  if (/^(?:sau|hundred)$/.test(w)) return 100
  return null
}

/**
 * Replaces spoken cardinals with digits.
 * Runs before scaling so "das hazaar" becomes "10 hazaar" and then 10000.
 */
export function wordsToDigits(text: string): string {
  return text.replace(/\b([a-z]+)\b/gi, (match) => {
    const value = WORD_NUMBERS[match.toLowerCase()]
    return value === undefined ? match : String(value)
  })
}

/**
 * Applies Indian number scales, including the fractional prefixes that have
 * no English equivalent: "dedh lakh" is 150000, not "1.5 lakh" spelled out.
 */
export function applyScales(text: string): string {
  let out = text

  // Fractional prefix directly before a scale word: "dedh lakh", "dhai sau".
  const fracNames = Object.keys(FRACTION_PREFIX).join("|")
  out = out.replace(
    new RegExp(
      `\\b(${fracNames})\\s+(crore|karod|karor|cr|lakh|lac|lakhs|lakhon|hazaar|hazar|hajar|thousand|sau|hundred)\\b`,
      "gi"
    ),
    (whole, frac: string, scale: string) => {
      const f = FRACTION_PREFIX[frac.toLowerCase()]
      const s = scaleValue(scale)
      return f !== undefined && s !== null ? String(Math.round(f * s)) : whole
    }
  )

  // "<n> sau <m>" is additive in Hindi: "do sau pachas" is 250.
  out = out.replace(
    /(\d+(?:\.\d+)?)\s*(?:sau|hundred)\s+(\d{1,2})\b/gi,
    (_whole, a: string, b: string) => String(Number(a) * 100 + Number(b))
  )

  // "<n> <scale>" for every remaining scale word.
  for (const [source, factor] of SCALES) {
    out = out.replace(
      new RegExp(`(\\d+(?:\\.\\d+)?)\\s*\\b${source}\\b`, "gi"),
      (whole, num: string) => {
        const n = Number(num)
        return Number.isFinite(n) ? String(Math.round(n * factor)) : whole
      }
    )
  }

  return out
}

/**
 * Cleans one speech transcript for the assistant.
 *
 * Intentionally conservative: it fixes numbers and currency, which the model
 * cannot recover on its own, and leaves wording alone so the user still reads
 * back roughly what they said and can spot a misheard amount.
 */
export function normalizeTranscript(raw: string): string {
  if (!raw) return ""

  let text = raw.trim()
  text = text.replace(FILLER, " ")
  // Digits split by the recogniser: "10 , 000".
  text = text.replace(/(\d)\s*,\s*(\d{3})\b/g, "$1$2")
  text = wordsToDigits(text)
  text = applyScales(text)
  text = text.replace(new RegExp(CURRENCY_SOURCE, "gi"), "rupees")
  // Collapse a repeated currency token: "10 rupees rupees".
  text = text.replace(/\brupees(?:\s+rupees)+\b/gi, "rupees")

  return text.replace(/\s{2,}/g, " ").trim()
}

/**
 * Scores a recognition alternative by how usable it is for logging money.
 * Used to pick among `maxAlternatives`, which costs nothing and measurably
 * beats always taking the recogniser's first guess.
 */
export function scoreTranscript(text: string, vocabulary: readonly string[] = []): number {
  if (!text.trim()) return -1
  let score = 0

  // An amount is the one thing almost every useful utterance contains.
  if (/\d/.test(text)) score += 5
  // A plausible rupee amount rather than a stray year or phone number.
  const amounts = text.match(/\d+(?:\.\d+)?/g) ?? []
  if (amounts.some((a) => Number(a) > 0 && Number(a) <= 10_000_000)) score += 3
  if (new RegExp(CURRENCY_SOURCE, "i").test(text)) score += 2

  // Known category or party words mean the model needs to guess less.
  const lower = text.toLowerCase()
  for (const word of vocabulary) {
    if (word.length > 2 && lower.includes(word.toLowerCase())) {
      score += 2
      break
    }
  }

  // Very short fragments are usually a clipped start.
  if (text.trim().split(/\s+/).length < 2) score -= 2
  return score
}

/** Picks the best of the recogniser's alternatives. */
export function pickBestAlternative(
  alternatives: readonly string[],
  vocabulary: readonly string[] = []
): string {
  let best = ""
  let bestScore = -Infinity
  for (const alt of alternatives) {
    const normalized = normalizeTranscript(alt)
    const score = scoreTranscript(normalized, vocabulary)
    if (score > bestScore) {
      bestScore = score
      best = normalized
    }
  }
  return best
}
