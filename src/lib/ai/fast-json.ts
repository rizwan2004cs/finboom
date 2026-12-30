import { parseJsonSafely } from "@/lib/blog/ai-generation"

// JSON generation for a person who is waiting. The blog's chain (generateParsedJson)
// favours quality and will retry for minutes; this one favours speed: quick models
// first, a time limit on every try, and straight on to the next model when one is
// busy, rate limited or gives an unusable answer.

export type FastAttempt = { name: string; run: (signal: AbortSignal) => Promise<string> }

const ATTEMPT_TIMEOUT_MS = 6_000
const TOTAL_BUDGET_MS = 20_000

// Groq answers in well under a second. Its free limits are per model, so the
// next model picks up when one is used up; a refusal costs about 50 ms.
const GROQ_FAST_MODELS: { id: string; extra: Record<string, unknown> }[] = [
  { id: "openai/gpt-oss-120b", extra: { reasoning_effort: "low" } },
  { id: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } },
  { id: "openai/gpt-oss-20b", extra: { reasoning_effort: "low" } },
]
const GEMINI_FAST_MODELS: { id: string; thinking: Record<string, unknown> }[] = [
  { id: "gemini-3.1-flash-lite", thinking: { thinkingLevel: "minimal" } },
  { id: "gemini-2.5-flash", thinking: { thinkingBudget: 0 } },
]

async function postJson(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal,
  })
  const data = await response.json()
  if (!response.ok) throw new Error(`${response.status} ${data?.error?.message ?? ""}`.slice(0, 200))
  return data
}

export function fastAttempts(prompt: string, maxTokens = 1024): FastAttempt[] {
  const attempts: FastAttempt[] = []
  const groqKey = process.env.GROQ_API_KEY
  if (groqKey) {
    for (const { id, extra } of GROQ_FAST_MODELS) {
      attempts.push({
        name: id,
        run: async (signal) => {
          const data = await postJson(
            "https://api.groq.com/openai/v1/chat/completions",
            { Authorization: `Bearer ${groqKey}` },
            {
              model: id,
              messages: [{ role: "user", content: prompt }],
              temperature: 0.2,
              max_completion_tokens: maxTokens,
              response_format: { type: "json_object" },
              ...extra,
            },
            signal
          )
          return data.choices?.[0]?.message?.content ?? ""
        },
      })
    }
  }
  const geminiKey = process.env.GEMINI_API_KEY
  if (geminiKey) {
    for (const { id, thinking } of GEMINI_FAST_MODELS) {
      attempts.push({
        name: id,
        run: async (signal) => {
          const data = await postJson(
            `https://generativelanguage.googleapis.com/v1beta/models/${id}:generateContent`,
            { "x-goog-api-key": geminiKey },
            {
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.2,
                maxOutputTokens: maxTokens,
                responseMimeType: "application/json",
                thinkingConfig: thinking,
              },
            },
            signal
          )
          const parts: { text?: string }[] = data.candidates?.[0]?.content?.parts ?? []
          return parts.map((p) => p.text ?? "").join("")
        },
      })
    }
  }
  return attempts
}

/**
 * Runs the attempts in order and returns the first answer that passes `isGood`. An answer that is only
 * `isUsable` is kept and returned if nothing better arrives, so a person still gets a reply.
 */
export async function firstGoodJson<T>(
  attempts: FastAttempt[],
  isUsable: (value: T) => boolean,
  isGood: (value: T) => boolean,
  { attemptMs = ATTEMPT_TIMEOUT_MS, totalMs = TOTAL_BUDGET_MS } = {}
): Promise<{ value: T; model: string }> {
  const deadline = Date.now() + totalMs
  const failures: string[] = []
  let spare: { value: T; model: string } | null = null

  for (const attempt of attempts) {
    const left = deadline - Date.now()
    if (left <= 0) break
    try {
      const value = parseJsonSafely<T>(await attempt.run(AbortSignal.timeout(Math.min(attemptMs, left))))
      if (value !== null && isUsable(value)) {
        if (isGood(value)) return { value, model: attempt.name }
        spare ??= { value, model: attempt.name }
        failures.push(`${attempt.name}: incomplete answer`)
      } else {
        failures.push(`${attempt.name}: unusable answer`)
      }
    } catch (err) {
      failures.push(`${attempt.name}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  if (spare) return spare
  throw new Error(`No AI model answered. ${failures.join(" | ") || "No provider keys are configured."}`)
}
