import { NextResponse } from "next/server"
import { clerkClient } from "@clerk/nextjs/server"
import { redeemCode } from "@/lib/desktop/handoff"

// Step 3 of the desktop sign-in: code + verifier become a one-time ticket that lasts a minute.
export async function POST(request: Request) {
  const secret = process.env.CLERK_SECRET_KEY
  if (!secret) return NextResponse.json({ error: "Sign-in is unavailable" }, { status: 503 })
  const body = await request.json().catch(() => null)
  const userId = redeemCode(body?.code, body?.verifier, secret)
  if (!userId) return NextResponse.json({ error: "This sign-in has expired. Try again from the app." }, { status: 400 })
  try {
    const clerk = await clerkClient()
    const { token } = await clerk.signInTokens.createSignInToken({ userId, expiresInSeconds: 60 })
    return NextResponse.json({ ticket: token }, { headers: { "Cache-Control": "no-store" } })
  } catch (err) {
    console.error("[desktop] ticket failed:", err)
    return NextResponse.json({ error: "Couldn't sign in. Try again." }, { status: 502 })
  }
}
