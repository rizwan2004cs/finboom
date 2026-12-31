import { generateParsedJson, type GenerateOptions } from "./ai-generation"
import { checkDraftFacts } from "./fact-check"
import { BLOG_FACTS, buildFactsBlock } from "./facts"

// A second AI model compares a draft with the facts sheet, and only the sentences
// it finds wrong are rewritten. The exact checks in fact-check.ts still decide what
// may be published: the judge can miss things, so its doubts go to the editor.
export type ReviewNote = { kind: "wrong" | "unverified" | "not-run"; sentence: string; reason: string }

type Finding = { n: number; kind: "wrong" | "unverified"; reason: string; says?: string; should?: string }
type Ask = <T>(prompt: string, options: GenerateOptions, validate?: (value: T) => boolean) => Promise<T>

export const MAX_REVIEW_ROUNDS = 3
const REVIEW_BUDGET_MS = 90_000
// The judge overlooks more in long lists.
const CLAIMS_PER_CALL = 35

// Sentences worth judging, copied exactly so a rewrite can be put back in place.
export function claimsIn(markdown: string): string[] {
  const sentences = markdown
    .split("\n")
    .filter((line) => !/^\s*(!\[|```|\|?[\s:|-]+$)/.test(line))
    .flatMap((line) => line.split(/(?<=[a-z0-9)%*`][.!?])\s+(?=[A-Z*`])/))
    .map((sentence) => sentence.trim())
  const isClaim = (sentence: string) => /\d/.test(sentence) || BLOG_FACTS.some((fact) => fact.mentions.test(sentence))
  return [...new Set(sentences)].filter((sentence) => sentence.length > 15 && isClaim(sentence))
}

const numbered = (claims: string[]) => claims.map((claim, i) => `${i + 1}. ${claim}`).join("\n")

const judgePrompt = (claims: string[]) => `You check an Indian personal finance article against a rule sheet.

${buildFactsBlock()}

SENTENCES:
${numbered(claims)}

Report only sentences with a problem:
- "wrong": it contradicts a CURRENT RULE, or states something NOT SETTLED as fact.
- "unverified": it states a tax rate, legal limit, deduction limit, government scheme rate or deadline that no rule above mentions, such as a Section 80D limit. List each of these, even if you believe it is right.
Do not report examples, sums, opinions, market returns, general advice, or history that is clearly described as past.
A rule about one asset does not apply to another. Before reporting "wrong", compare the figures once more: if they match the rule, leave the sentence out. An older date beside a correct rate is not wrong.
Go through every sentence in order. Table rows count as sentences.
Return JSON: {"findings":[{"n":<sentence number>,"kind":"wrong"|"unverified","says":"<the wrong words, copied exactly from the sentence>","should":"<what they should be>","reason":"<one short sentence>"}]}. Use an empty list if there are none.`

const fixPrompt = (items: { text: string; reason: string }[]) => `Correct these passages from an Indian personal finance article.

${buildFactsBlock()}

SENTENCES TO CORRECT:
${items.map(({ text, reason }, i) => `${i + 1}. ${text}\n   Problem: ${reason}`).join("\n")}

Change only what is wrong and keep the tone, length and markdown. Keep every "|" in a table row. In a diagram line change only the words: keep every quote, bracket, arrow and slice size, and add none. If a correct figure is not in the rules, remove the figure.
Return JSON: {"fixes":[{"n":<sentence number>,"text":"<corrected sentence>"}]}`

// A complaint must quote the sentence and propose something different. This drops
// the false alarms where the judge only restates a rule the sentence already follows.
function isGrounded(finding: Finding, claim: string): boolean {
  if (finding.kind === "unverified") return true
  const plain = (text: unknown) => String(text ?? "").toLowerCase().replace(/[\s`*]+/g, " ").trim()
  const says = plain(finding.says)
  return says !== "" && plain(claim).includes(says) && says !== plain(finding.should)
}

async function judge(claims: string[], ask: Ask): Promise<Finding[]> {
  const findings: Finding[] = []
  for (let start = 0; start < claims.length; start += CLAIMS_PER_CALL) {
    const batch = await judgeBatch(claims.slice(start, start + CLAIMS_PER_CALL), ask)
    findings.push(...batch.map((finding) => ({ ...finding, n: finding.n + start })))
  }
  return findings
}

async function judgeBatch(claims: string[], ask: Ask): Promise<Finding[]> {
  const { findings } = await ask<{ findings: Finding[] }>(
    judgePrompt(claims),
    { temperature: 0, maxOutputTokens: 4000, first: "Groq", rounds: 1 },
    (value) => Array.isArray(value?.findings)
  )
  return findings.filter((f) => claims[f?.n - 1] && (f.kind === "wrong" || f.kind === "unverified") && isGrounded(f, claims[f.n - 1]))
}

// Slices are sizes that belong together, so changing one is the editor's call.
const isPieSlice = (claim: string) => /^"[^"]*"\s*:\s*[\d.]+$/.test(claim)

const pipes = (text: string) => text.split("|").length

// Quotes, brackets and arrows hold a diagram together, and a slice's size is not a
// tax rate, so a diagram line may only change its words.
const isDiagramLine = (line: string) => /^\s*"[^"]*"\s*:|-->|---|==>|-\.->|^\s*\w+[[({]/.test(line)
const diagramShape = (line: string) => line.replace(/:\s*([\d.]+)\s*$/, ":$1").match(/["[\](){}|]|-->|---|==>|-\.->|:[\d.]+$/g)?.join("") ?? ""

// Models like typographic spaces and hyphens that break searching and wrapping.
const plainCharacters = (text: string) => text.replace(/[\u00a0\u202f]/g, " ").replace(/\u2011/g, "-")

// Null when a rewrite would break the layout or state another known-wrong rule.
export function acceptFix(original: string, text: unknown): string | null {
  if (typeof text !== "string") return null
  const fixed = plainCharacters(text).trim()
  if (isDiagramLine(original) && diagramShape(fixed) !== diagramShape(original)) return null
  const broken = !fixed || fixed.includes("\n") || pipes(fixed) !== pipes(original) || fixed.length > original.length * 2 + 80
  return broken || checkDraftFacts(fixed, { facts: [] }).length > 0 ? null : fixed
}

// One rewrite per item, in order. Null where the model gave none that is safe to use.
export async function suggestFixes(
  items: { text: string; reason: string }[],
  ask: Ask = generateParsedJson
): Promise<(string | null)[]> {
  const { fixes } = await ask<{ fixes: { n: number; text: string }[] }>(
    fixPrompt(items),
    { temperature: 0.2, maxOutputTokens: 6000, rounds: 1 },
    (value) => Array.isArray(value?.fixes)
  )
  return items.map(({ text }, i) => acceptFix(text, fixes.find((fix) => fix?.n === i + 1)?.text))
}

export async function reviewAndFix(
  markdown: string,
  ask: Ask = generateParsedJson
): Promise<{ content: string; notes: ReviewNote[]; fixed: number }> {
  const deadline = Date.now() + REVIEW_BUDGET_MS
  let content = markdown
  let notes: ReviewNote[] = []
  let fixed = 0

  for (let round = 1; round <= MAX_REVIEW_ROUNDS; round++) {
    const claims = claimsIn(content)
    // Known-wrong rules are certain, so they are fixed even if the judge misses them.
    const known: Finding[] = claims.flatMap((claim, i) =>
      checkDraftFacts(claim, { facts: [] }).slice(0, 1).map((issue) => ({ n: i + 1, kind: "wrong" as const, reason: issue.message }))
    )
    let judged: Finding[] = []
    let judgeError: string | null = null
    try {
      judged = await judge(claims, ask)
    } catch (err) {
      judgeError = err instanceof Error ? err.message.slice(0, 200) : "Unknown error."
    }
    const findings = [...known, ...judged.filter((f) => !known.some((k) => k.n === f.n))]
    notes = findings.map((f) => ({ kind: f.kind, sentence: claims[f.n - 1], reason: String(f.reason ?? "") }))
    if (judgeError) notes.push({ kind: "not-run", sentence: "", reason: judgeError })

    const wrong = findings.filter((f) => f.kind === "wrong" && !isPieSlice(claims[f.n - 1]))
    // The last round only checks, so no rewrite goes out unread.
    if (wrong.length === 0 || round === MAX_REVIEW_ROUNDS || Date.now() > deadline) break

    let changed = 0
    try {
      const fixes = await suggestFixes(wrong.map(({ n, reason }) => ({ text: claims[n - 1], reason })), ask)
      for (const [i, { n }] of wrong.entries()) {
        const original = claims[n - 1]
        const text = fixes[i]
        if (!text || text === original) continue
        content = content.split(original).join(text)
        changed++
      }
    } catch {
      break
    }
    if (changed === 0) break
    fixed += changed
  }
  return { content, notes, fixed }
}
