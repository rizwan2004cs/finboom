import { NextResponse } from "next/server"
import { createAdminClient } from "@/utils/supabase/admin"
import { buildHealthReport } from "@/lib/health-check"

// Public on purpose: uptime monitors call it without a login. It reports only "ok" or "down" per
// dependency, never counts, versions, error text or keys. The database probe reads one row id.
export const dynamic = "force-dynamic"

export async function GET() {
  const { httpStatus, body } = await buildHealthReport(async () => {
    const { error } = await createAdminClient().from("profiles").select("id").limit(1)
    return !error
  })
  return NextResponse.json(body, { status: httpStatus, headers: { "Cache-Control": "no-store" } })
}

// Monitors that can only send HEAD (some free plans) get the same status code, no body.
export async function HEAD() {
  const { httpStatus } = await buildHealthReport(async () => {
    const { error } = await createAdminClient().from("profiles").select("id").limit(1)
    return !error
  })
  return new NextResponse(null, { status: httpStatus, headers: { "Cache-Control": "no-store" } })
}
