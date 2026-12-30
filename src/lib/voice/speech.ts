// Browser speech input and output for the assistant.
//
// Latency budget, and where it actually goes:
//
//   tap -> recogniser running      ~100ms   browser
//   speech -> interim text         ~150ms   browser, shown live
//   silence -> final transcript    ~800ms   browser endpointing  <- the win
//   assistant round trip           1-3s     Gemini, non-streaming
//   reply -> speech                 ~50ms   browser
//
// The browser's own endpointing is the only part we can cut, and it is worth
// roughly a second. Chrome waits a conservative amount of silence before
// firing a final result, tuned for dictation rather than for short commands.
// We run our own silence timer over the interim stream and stop the recogniser
// ourselves, which promotes the interim text to final immediately.
//
// Perceived latency matters as much as measured latency, so interim text is
// surfaced the moment it arrives: the user sees words appear while speaking
// and never waits on a blank field.

import { isDesktopApp } from "@/lib/desktop/client"
import { pickBestAlternative, normalizeTranscript } from "./normalize"

// The API is still vendor-prefixed in Chrome and unimplemented in Firefox.
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechResultEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  onspeechend: (() => void) | null
}

interface SpeechResultEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: {
      isFinal: boolean
      length: number
      [alt: number]: { transcript: string; confidence: number }
    }
  }
}

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  // The desktop app exposes the API, but the speech service behind it only works in real browsers.
  if (typeof window === "undefined" || isDesktopApp()) return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isVoiceInputSupported(): boolean {
  return getRecognitionCtor() !== null
}

export function isVoiceOutputSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window
}

export type VoiceSession = {
  /** Stops listening and lets the current utterance finalise. */
  stop(): void
  /** Drops the session without emitting a result. */
  cancel(): void
}

export type VoiceHandlers = {
  /** Live partial text, for showing words as they are spoken. */
  onInterim?(text: string): void
  /** Normalised final transcript. Fires at most once per session. */
  onFinal(text: string): void
  onError?(kind: "no-speech" | "not-allowed" | "network" | "unknown"): void
  onEnd?(): void
}

export type VoiceOptions = {
  /**
   * en-IN is deliberate. It carries Indian names, place names and rupee
   * phrasing far better than en-US, and unlike hi-IN it still handles the
   * English half of Hinglish, which is how people actually speak here.
   */
  lang?: string
  /**
   * Silence after speech before we finalise. 900ms is short enough to feel
   * immediate and long enough to survive the pause in "spent 200 ... on tea".
   */
  silenceMs?: number
  /** Hard cap so a stuck mic cannot listen forever. */
  maxMs?: number
  /** Category and party words, used to pick between alternatives. */
  vocabulary?: readonly string[]
}

/**
 * Starts one listening session. Returns null when the browser has no
 * recogniser, so callers can hide the affordance rather than fail on tap.
 */
export function listen(handlers: VoiceHandlers, options: VoiceOptions = {}): VoiceSession | null {
  const Ctor = getRecognitionCtor()
  if (!Ctor) return null

  const { lang = "en-IN", silenceMs = 900, maxMs = 15_000, vocabulary = [] } = options

  const recognition = new Ctor()
  recognition.lang = lang
  // Continuous keeps the stream open so our own silence timer decides when the
  // utterance is over, instead of the browser's slower endpointing.
  recognition.continuous = true
  recognition.interimResults = true
  // Cheap accuracy: more candidates to choose from, scored locally.
  recognition.maxAlternatives = 3

  let settled = false
  let bestFinal = ""
  let lastInterim = ""
  let silenceTimer: ReturnType<typeof setTimeout> | undefined
  let maxTimer: ReturnType<typeof setTimeout> | undefined

  const clearTimers = () => {
    if (silenceTimer) clearTimeout(silenceTimer)
    if (maxTimer) clearTimeout(maxTimer)
    silenceTimer = undefined
    maxTimer = undefined
  }

  const settle = () => {
    if (settled) return
    settled = true
    clearTimers()
    const text = bestFinal || normalizeTranscript(lastInterim)
    try {
      recognition.stop()
    } catch {
      /* already stopped */
    }
    if (text) handlers.onFinal(text)
    handlers.onEnd?.()
  }

  const armSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer)
    silenceTimer = setTimeout(settle, silenceMs)
  }

  recognition.onresult = (event) => {
    let interim = ""
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i]
      const alternatives: string[] = []
      for (let a = 0; a < result.length; a++) alternatives.push(result[a].transcript)

      if (result.isFinal) {
        const picked = pickBestAlternative(alternatives, vocabulary)
        bestFinal = bestFinal ? `${bestFinal} ${picked}`.trim() : picked
      } else {
        interim += alternatives[0] ?? ""
      }
    }

    if (interim) {
      lastInterim = bestFinal ? `${bestFinal} ${interim}` : interim
      handlers.onInterim?.(lastInterim)
    } else if (bestFinal) {
      handlers.onInterim?.(bestFinal)
    }
    // Any speech resets the clock; silence for `silenceMs` ends the turn.
    armSilence()
  }

  recognition.onerror = (event) => {
    clearTimers()
    if (settled) return
    settled = true
    const kind =
      event.error === "no-speech" || event.error === "not-allowed" || event.error === "network"
        ? event.error
        : "unknown"
    handlers.onError?.(kind)
    handlers.onEnd?.()
  }

  // Fires when the browser detects the end of speech; start our short timer
  // rather than waiting out the browser's own, much longer, endpointing.
  recognition.onspeechend = () => armSilence()
  recognition.onend = () => {
    if (!settled) settle()
  }

  try {
    recognition.start()
  } catch {
    // start() throws if a session is already running.
    return null
  }
  maxTimer = setTimeout(settle, maxMs)

  return {
    stop: settle,
    cancel: () => {
      if (settled) return
      settled = true
      clearTimers()
      try {
        recognition.abort()
      } catch {
        /* already stopped */
      }
      handlers.onEnd?.()
    },
  }
}

/** Cancels anything currently being spoken. */
export function stopSpeaking(): void {
  if (!isVoiceOutputSupported()) return
  window.speechSynthesis.cancel()
}

/**
 * Speaks a reply. Prefers an Indian English voice so rupee amounts and names
 * are pronounced correctly, and truncates: a spoken receipt should be a
 * sentence, not a paragraph.
 */
export function speak(text: string, opts: { lang?: string; maxChars?: number } = {}): void {
  if (!isVoiceOutputSupported()) return
  const { lang = "en-IN", maxChars = 240 } = opts
  const clean = text.replace(/\s+/g, " ").trim()
  if (!clean) return

  // Barge-in: a new reply always replaces the old one.
  window.speechSynthesis.cancel()

  const utterance = new SpeechSynthesisUtterance(clean.slice(0, maxChars))
  utterance.lang = lang
  utterance.rate = 1.05
  utterance.pitch = 1

  const voices = window.speechSynthesis.getVoices()
  const preferred =
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang?.startsWith("en-IN")) ??
    voices.find((v) => v.lang?.startsWith("en"))
  if (preferred) utterance.voice = preferred

  window.speechSynthesis.speak(utterance)
}
