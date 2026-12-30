import { createHash, createHmac, timingSafeEqual } from "node:crypto"

// Sign-in for the desktop app. Google refuses to run inside an embedded window, so the app opens the
// person's normal browser (the pattern in RFC 8252, with PKCE):
//   1. The app keeps a random verifier and opens /desktop-auth with its hash, the challenge.
//   2. The signed-in person presses a button. The browser gets a short-lived code tied to that challenge
//      and passes it to the app on 127.0.0.1.
//   3. The app swaps code + verifier for a one-time sign-in ticket.
// A stolen code is useless without the verifier, which never leaves the app.

const CODE_TTL_MS = 2 * 60 * 1000
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/ // base64url of a SHA-256

export const isChallenge = (value: unknown): value is string => typeof value === "string" && CHALLENGE.test(value)

/** Only ports an ordinary program can open. */
export function parsePort(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4,5}$/.test(value)) return null
  const port = Number(value)
  return port >= 1024 && port <= 65535 ? port : null
}

export const challengeFor = (verifier: string) => createHash("sha256").update(verifier).digest("base64url")

function sign(payload: string, secret: string): Buffer {
  // A key of its own, so this signature can never stand in for anything else made with the same secret.
  const key = createHmac("sha256", secret).update("finboom-desktop-handoff-v1").digest()
  return createHmac("sha256", key).update(payload).digest()
}

export function createCode(userId: string, challenge: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, c: challenge, e: now + CODE_TTL_MS })).toString("base64url")
  return `${payload}.${sign(payload, secret).toString("base64url")}`
}

/** The user id the code was made for, or null when it is forged, expired or not this app's. */
export function redeemCode(code: unknown, verifier: unknown, secret: string, now = Date.now()): string | null {
  if (typeof code !== "string" || typeof verifier !== "string" || code.length > 1000 || verifier.length < 43 || verifier.length > 128) return null
  const [payload, signature, extra] = code.split(".")
  if (!payload || !signature || extra !== undefined) return null
  const expected = sign(payload, secret)
  const given = Buffer.from(signature, "base64url")
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const { u, c, e } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))
    if (typeof u !== "string" || typeof e !== "number" || now > e || c !== challengeFor(verifier)) return null
    return u
  } catch {
    return null
  }
}
