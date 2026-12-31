import { NextRequest, NextResponse } from "next/server"
import { describeScan, PUBLISHED_ARTICLES_QUERY, scanArticles, type PublishedArticle } from "@/lib/blog/article-scan"
import { isCronRequest } from "@/lib/cron-auth"
import { sendOpsAlertEmail } from "@/lib/email/send"
import { sanityClient } from "@/lib/sanity"

export const maxDuration = 60

// GET /api/cron/article-scan - Weekly. Emails the site owner any published
// article that states an outdated rule. Reads articles, never edits them.
export async function GET(req: NextRequest) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const articles = await sanityClient.fetch<PublishedArticle[]>(PUBLISHED_ARTICLES_QUERY)
    if (articles.length === 0) throw new Error("No published articles were returned, so nothing was checked.")

    const scan = scanArticles(articles)
    const report = describeScan(scan)
    const email = report ? await sendOpsAlertEmail(report.subject, report.body) : null
    const summary = {
      scanned: scan.scanned,
      outdated: scan.outdated.map((article) => article.slug),
      expiredFacts: scan.expiredFacts.map((fact) => fact.id),
      emailed: email?.sent ?? false,
      ...(email?.error && { emailError: email.error }),
    }
    console.log(JSON.stringify({ event: "article_scan", ...summary }))
    // A report nobody received is a failed run.
    const failed = email !== null && !email.sent
    return NextResponse.json({ ok: !failed, ...summary }, { status: failed ? 500 : 200 })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown article scan error."
    console.error(JSON.stringify({ event: "article_scan", status: "error", message }))
    await sendOpsAlertEmail("FinBoom blog: weekly article scan failed", `No articles were checked.\n\nError:\n${message}`)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
