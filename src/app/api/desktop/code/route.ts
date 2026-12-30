import { NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { createCode, isChallenge } from "@/lib/desktop/handoff"

// Step 2 of the desktop sign-in: a code for the signed-in person, tied to the app's challenge.
export async function POST(request: Request) {
  // Cookies only: a request from another site must not be able to mint a code.
  const origin = request.headers.get("origin")
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const secret = process.env.CLERK_SECRET_KEY
  if (!isChallenge(body?.challenge)) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  if (!secret) return NextResponse.json({ error: "Sign-in is unavailable" }, { status: 503 })
  return NextResponse.json({ code: createCode(userId, body.challenge, secret) }, { headers: { "Cache-Control": "no-store" } })
}
