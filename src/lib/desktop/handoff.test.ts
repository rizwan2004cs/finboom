import { describe, expect, it } from "vitest"
import { challengeFor, createCode, isChallenge, parsePort, redeemCode } from "./handoff"

const secret = "test-secret"
const verifier = "v".repeat(43)
const challenge = challengeFor(verifier)

describe("desktop sign-in code", () => {
  it("works for the app that asked", () => {
    expect(isChallenge(challenge)).toBe(true)
    expect(redeemCode(createCode("user_1", challenge, secret), verifier, secret)).toBe("user_1")
  })
  it("is useless without the verifier", () => {
    expect(redeemCode(createCode("user_1", challenge, secret), "w".repeat(43), secret)).toBeNull()
    expect(redeemCode(createCode("user_1", challenge, secret), challenge, secret)).toBeNull()
  })
  it("expires", () => {
    const code = createCode("user_1", challenge, secret, 1000)
    expect(redeemCode(code, verifier, secret, 1000 + 119_000)).toBe("user_1")
    expect(redeemCode(code, verifier, secret, 1000 + 121_000)).toBeNull()
  })
  it("rejects forged, altered and malformed codes", () => {
    const code = createCode("user_1", challenge, secret)
    const other = Buffer.from(JSON.stringify({ u: "user_2", c: challenge, e: Date.now() + 9999 })).toString("base64url")
    for (const bad of [createCode("user_1", challenge, "wrong"), `${other}.${code.split(".")[1]}`, `${code}.x`, code.split(".")[0], "", null, 5, {}])
      expect(redeemCode(bad, verifier, secret)).toBeNull()
  })
})

describe("parsePort", () => {
  it("accepts ordinary ports only", () => {
    expect(parsePort("51234")).toBe(51234)
    for (const bad of ["80", "70000", "1e4", "8080/x", "8080@evil.com", undefined, ["8080"]]) expect(parsePort(bad)).toBeNull()
  })
})
