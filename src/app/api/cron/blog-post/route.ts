import { NextRequest, NextResponse } from "next/server"
import { describeIssues } from "@/lib/blog/fact-check"
import { runBlogAutomation } from "@/lib/blog/run-automation"
import { isCronRequest } from "@/lib/cron-auth"
import { sendOpsAlertEmail } from "@/lib/email/send"
import { absoluteUrl } from "@/lib/site"

// The multi-step pipeline (outline -> draft -> optional expand -> images
// -> hero upload) makes several model calls, so allow extra headroom.
export const maxDuration = 300

// GET /api/cron/blog-post - Writes one draft and emails the owner to review it.
// Not scheduled at the moment.
export async function GET(req: NextRequest) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const result = await runBlogAutomation()
    // One structured line per run, including skips, so "did it run?" is
    // answerable from the logs.
    console.log(
      JSON.stringify({
        event: "blog_cron",
        status: result.status,
        ...(result.status === "skipped" && { reason: result.reason, latest: result.publishedAt }),
        ...(result.status === "drafted" && { title: result.title }),
      })
    )

    if (result.status === "skipped") {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: result.reason,
        latestTitle: result.latestTitle,
        publishedAt: result.publishedAt,
      })
    }

    if (result.status === "no_topic") {
      await sendOpsAlertEmail(
        "FinBoom blog cron: no draft written",
        "The blog automation ran but found no topic to write.\n\n" +
          "No topic was available from the Supabase queue or AI fallback generation. " +
          "Check the blog_topics queue and the AI provider keys."
      )
      return NextResponse.json(
        { error: "No topic available from seed list or fallback generation." },
        { status: 500 }
      )
    }

    if (result.status === "blocked") {
      const details = result.issues.map((issue) => `- ${issue.message}\n  ${issue.sentence}`).join("\n")
      await sendOpsAlertEmail(
        "FinBoom blog: draft blocked by the fact check",
        `${describeIssues(result.title, result.issues)}\n\n${details}`
      )
      return NextResponse.json({ ok: true, blocked: true, title: result.title, issues: result.issues })
    }

    const email = await sendOpsAlertEmail(
      "FinBoom blog: a draft is ready to review",
      `${result.title}\n\nRead it, then publish or discard it:\n${absoluteUrl("/blog/automation/draft")}\n\nNothing is published until you do.`
    )
    return NextResponse.json({ ok: true, drafted: true, title: result.title, emailed: email.sent })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown blog automation error."
    console.error(JSON.stringify({ event: "blog_cron", status: "error", message }))
    await sendOpsAlertEmail(
      "FinBoom blog cron: no draft written",
      `The blog automation failed and no draft was written.\n\nError:\n${message}`
    )
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
