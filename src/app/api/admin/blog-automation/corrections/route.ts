import { revalidatePath } from "next/cache"
import { NextResponse } from "next/server"
import { requireEditorRole } from "@/lib/blog/admin-auth"
import { applyCorrections, CorrectionError, suggestCorrections, type Change } from "@/lib/blog/corrections"

export const maxDuration = 120

type Body = { slug?: unknown; rev?: unknown; changes?: unknown }

const isChange = (value: unknown): value is Change =>
  ["id", "before", "after"].every((key) => typeof (value as Record<string, unknown> | null)?.[key] === "string")

async function handle(request: Request, action: (slug: string, body: Body) => Promise<object>) {
  const denied = await requireEditorRole()
  if (denied) return NextResponse.json({ error: denied.error }, { status: denied.status })

  const body: Body | null = await request.json().catch(() => null)
  if (typeof body?.slug !== "string") return NextResponse.json({ error: "Article is required." }, { status: 400 })
  try {
    return NextResponse.json(await action(body.slug, body))
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Something went wrong."
    return NextResponse.json({ error: message }, { status: err instanceof CorrectionError ? 409 : 500 })
  }
}

// POST - Drafts a fix for each outdated passage. Changes nothing.
export const POST = (request: Request) => handle(request, (slug) => suggestCorrections(slug))

// PUT - Publishes the corrections the editor approved.
export const PUT = (request: Request) =>
  handle(request, async (slug, { rev, changes }) => {
    if (typeof rev !== "string" || !Array.isArray(changes) || !changes.every(isChange)) {
      throw new CorrectionError("The corrections are incomplete. Reload the page.")
    }
    const result = await applyCorrections(slug, rev, changes)
    revalidatePath(`/blog/${slug}`)
    revalidatePath(`/dashboard/blog/${slug}`)
    return result
  })
