import { NextResponse } from "next/server"
import { auth, clerkClient } from "@clerk/nextjs/server"
import { createAdminClient } from "@/utils/supabase/admin"
import { verifiedPrimaryEmail } from "@/lib/legacy-claim"

// After the Clerk dev -> production move every person has a new user id. On their
// first sign-in the browser calls this once; we look up their VERIFIED email in
// legacy_user_map and re-key their old rows to the new id (a single transaction
// inside claim_legacy_data). Safe to call repeatedly: once claimed, or when there
// is nothing to claim, it changes nothing.
export async function POST() {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const client = await clerkClient()
  const user = await client.users.getUser(userId)
  const email = verifiedPrimaryEmail(user)
  if (!email) {
    return NextResponse.json({ claimed: false, reason: "no_verified_email" })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc("claim_legacy_data", {
    p_new_user_id: userId,
    p_email: email,
  })
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json(data)
}
