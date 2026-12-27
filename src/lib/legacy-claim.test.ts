import { describe, it, expect } from "vitest"
import { verifiedPrimaryEmail, isFinalClaimResult } from "./legacy-claim"

const email = (id: string, emailAddress: string, status: string | null) => ({
  id,
  emailAddress,
  verification: status === null ? null : { status },
})

describe("verifiedPrimaryEmail", () => {
  it("returns the verified primary email, trimmed and lower-cased", () => {
    const u = {
      primaryEmailAddressId: "e2",
      emailAddresses: [email("e1", "other@x.com", "verified"), email("e2", " Me@Example.COM ", "verified")],
    }
    expect(verifiedPrimaryEmail(u)).toBe("me@example.com")
  })

  it("refuses an unverified primary email", () => {
    const u = { primaryEmailAddressId: "e1", emailAddresses: [email("e1", "me@x.com", "unverified")] }
    expect(verifiedPrimaryEmail(u)).toBeNull()
  })

  it("does not fall back to a different verified address when the primary is unverified", () => {
    const u = {
      primaryEmailAddressId: "e1",
      emailAddresses: [email("e1", "me@x.com", "unverified"), email("e2", "other@x.com", "verified")],
    }
    expect(verifiedPrimaryEmail(u)).toBeNull()
  })

  it("returns null when there is no email or no verification info", () => {
    expect(verifiedPrimaryEmail({ primaryEmailAddressId: null, emailAddresses: [] })).toBeNull()
    expect(
      verifiedPrimaryEmail({ primaryEmailAddressId: "e1", emailAddresses: [email("e1", "me@x.com", null)] }),
    ).toBeNull()
  })
})

describe("isFinalClaimResult", () => {
  it("stops asking after a claim, when nothing exists, when data already exists, or on the old login", () => {
    expect(isFinalClaimResult({ claimed: true })).toBe(true)
    expect(isFinalClaimResult({ claimed: false, reason: "nothing_to_claim" })).toBe(true)
    expect(isFinalClaimResult({ claimed: false, reason: "new_account_has_data" })).toBe(true)
    expect(isFinalClaimResult({ claimed: false, reason: "same_id" })).toBe(true)
  })

  it("keeps asking when the email was not verified or the call was incomplete", () => {
    expect(isFinalClaimResult({ claimed: false, reason: "no_verified_email" })).toBe(false)
    expect(isFinalClaimResult({ claimed: false, reason: "missing_input" })).toBe(false)
    expect(isFinalClaimResult({ claimed: false })).toBe(false)
  })
})
