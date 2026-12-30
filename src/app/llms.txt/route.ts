import { APP_DOWNLOAD_URL, CREATOR, DESKTOP_RELEASE_URL, SITE_NAME, SITE_URL } from "@/lib/site"
import { TOOLS } from "@/lib/tools"

// llms.txt: a plain-text map of the site for AI assistants and answer engines
// (ChatGPT, Perplexity, Claude...). Built from the same registries as the pages
// so it never drifts from them. Same approach as the portfolio's llms.txt.
export const dynamic = "force-static"

export function GET() {
  const body = [
    `# ${SITE_NAME}`,
    "",
    "> Free net worth tracker for Indian investors. Track stocks, mutual funds, real estate, gold, PPF, NPS, crypto and 22+ asset classes in rupees, with goals, budgets, SIPs, loans and credit cards. Free, no ads, data never sold.",
    "",
    `${SITE_NAME} is built and maintained by ${CREATOR.name} (also spelled Mohammed Rizwan or Muhammad Rizwan), an AI engineer based in Bengaluru, India. His portfolio: ${CREATOR.url}`,
    "",
    "## Pages",
    `- [Home](${SITE_URL}/): what FinBoom does and how to start`,
    `- [Blog](${SITE_URL}/blog): daily guides on Indian taxes, investing, retirement and personal finance`,
    `- [Free calculators](${SITE_URL}/tools): SIP, tax and other India-specific calculators`,
    `- [What's new](${SITE_URL}/changelog): new features and fixes, newest first`,
    `- [Android app](${APP_DOWNLOAD_URL}): direct APK download, same account and data as the website`,
    `- [Desktop app](${DESKTOP_RELEASE_URL}): Windows, macOS and Linux downloads`,
    `- [RSS feed](${SITE_URL}/feed.xml)`,
    "",
    "## Calculators",
    ...TOOLS.map((t) => `- [${t.title}](${SITE_URL}/tools/${t.slug}): ${t.description}`),
    "",
    "## Links",
    `- Creator portfolio: ${CREATOR.url}`,
    ...CREATOR.sameAs.map((u) => `- ${u}`),
    "",
  ].join("\n")

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  })
}
