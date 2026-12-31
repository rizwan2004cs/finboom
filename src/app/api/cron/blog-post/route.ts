import { NextRequest, NextResponse } from "next/server"
import { describeIssues } from "@/lib/blog/fact-check"
import { runBlogAutomation } from "@/lib/blog/run-automation"
import { sendOpsAlertEmail } from "@/lib/email/send"

// The multi-step pipeline (outline -> draft -> optional expand -> images
// -> hero upload) makes several model calls, so allow extra headroom.
export const maxDuration = 300

const CRON_SECRET = process.env.CRON_SECRET

function ensureCronAuth(req: NextRequest) {
  const authHeader = req.headers.get("authorization")
  if (CRON_SECRET && authHeader !== `Bearer ${CRON_SECRET}`) {
    return false
  }
  return true
}

// GET /api/cron/blog-post - Generates and publishes one post a day. It is
// scheduled twice (morning and a retry later the same day): the 12h guard in
// runBlogAutomation makes the retry a no-op when the morning run succeeded, and
// a self-healing re-run when it failed.
export async function GET(req: NextRequest) {
  if (!ensureCronAuth(req)) {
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
        ...(result.status === "published" && { slug: result.slug }),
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
        "FinBoom blog cron: no post published",
        "The daily blog automation ran but found no topic to publish.\n\n" +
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

    return NextResponse.json({
      ok: true,
      published: true,
      topic: result.topic,
      topicSource: result.topicSource,
      title: result.title,
      slug: result.slug,
      notification: result.notification,
      queue: result.queue,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown blog automation error."
    console.error(JSON.stringify({ event: "blog_cron", status: "error", message }))
    await sendOpsAlertEmail(
      "FinBoom blog cron: no post published",
      `The daily blog automation failed and nothing was published.\n\nError:\n${message}`
    )
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
