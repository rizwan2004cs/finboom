import { NextResponse } from "next/server"
import { requireEditorRole } from "@/lib/blog/admin-auth"
import { discardDraft, publishDraft } from "@/lib/blog/drafts"

// Publishing also emails subscribers.
export const maxDuration = 120

async function handle<T extends { ok: boolean }>(request: Request, action: (id: string, rev: string) => Promise<T>) {
  const denied = await requireEditorRole()
  if (denied) return NextResponse.json({ error: denied.error }, { status: denied.status })

  const body = await request.json().catch(() => null)
  if (typeof body?.id !== "string" || typeof body?.rev !== "string") {
    return NextResponse.json({ error: "Draft id and revision are required." }, { status: 400 })
  }
  try {
    const result = await action(body.id, body.rev)
    return NextResponse.json(result, { status: result.ok ? 200 : 409 })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Draft update failed." }, { status: 500 })
  }
}

// POST - Publishes the reviewed draft and notifies subscribers.
export const POST = (request: Request) => handle(request, publishDraft)

// DELETE - Discards the draft and skips its topic.
export const DELETE = (request: Request) => handle(request, discardDraft)
