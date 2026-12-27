// Helpers for re-attaching a person's old data after the Clerk dev -> production
// move. Production gives everyone a new user id; the database still keys their
// rows to the old id. See supabase/migrations/20261228000000_legacy_user_claim.sql.

type ClerkEmail = {
  id: string
  emailAddress: string
  verification?: { status?: string | null } | null
}

type ClerkUserLike = {
  primaryEmailAddressId?: string | null
  emailAddresses: ClerkEmail[]
}

/**
 * The user's primary email, only if Clerk has verified it. An unverified address
 * must never be used to claim someone else's data.
 */
export function verifiedPrimaryEmail(user: ClerkUserLike): string | null {
  const primary =
    user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId) ??
    user.emailAddresses[0]
  if (!primary) return null
  if (primary.verification?.status !== "verified") return null
  const email = primary.emailAddress.trim().toLowerCase()
  return email.length > 0 ? email : null
}

/** Reasons after which the browser should stop asking (the answer won't change). */
const FINAL_REASONS = new Set(["nothing_to_claim", "new_account_has_data", "same_id"])

export type ClaimResult = { claimed: boolean; reason?: string }

export function isFinalClaimResult(r: ClaimResult): boolean {
  return r.claimed === true || (r.reason !== undefined && FINAL_REASONS.has(r.reason))
}
