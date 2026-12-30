#!/usr/bin/env node
// Indexing guard: fails (exit 1) if any site regresses on the things that have broken Google/Bing
// indexing before. Run: node scripts/check-indexing.mjs   (no dependencies, Node 18+)

const SITES = [
  { name: "portfolio", origin: "https://mohammad-rizwan.com", redirectFrom: ["https://www.mohammad-rizwan.com/", "https://mohammad-rizwan.tech/"] },
  { name: "finboom", origin: "https://finboom.mohammad-rizwan.com", redirectFrom: ["https://finboom-cyan.vercel.app/", "https://finboom.mohammad-rizwan.tech/"] },
  { name: "cpl", origin: "https://cpl.mohammad-rizwan.com", redirectFrom: ["https://campus-league-auction-arena.vercel.app/"] },
]
// mohammad-rizwan.tech is not being renewed: once it lapses its redirects stop, which is expected.
const TECH_EXPIRES = Date.parse("2027-02-20T00:00:00Z")
const MAX_URLS_PER_SITE = 25
const UA = { "user-agent": "Mozilla/5.0 (compatible; indexing-guard/1.0)" }

const failures = []
const fail = (site, msg) => failures.push(`[${site}] ${msg}`)

async function get(url, init = {}) {
  return fetch(url, { headers: UA, redirect: "manual", signal: AbortSignal.timeout(20000), ...init })
}

function metaRobots(html) {
  const m = html.match(/<meta[^>]+name=["']robots["'][^>]*>/i)
  return m ? m[0].toLowerCase() : ""
}
function canonicalOf(html) {
  const m = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i)
  const h = m && m[0].match(/href=["']([^"']+)["']/i)
  return h ? h[1] : null
}

async function checkSite({ name, origin, redirectFrom }) {
  // robots.txt
  const r = await get(`${origin}/robots.txt`)
  const robots = await r.text()
  if (r.status !== 200) fail(name, `robots.txt returned ${r.status}`)
  if (!/text\/plain/i.test(r.headers.get("content-type") ?? "")) fail(name, `robots.txt content-type is ${r.headers.get("content-type")} (must be text/plain, not an HTML fallback)`)
  if (/^\s*Host\s*:/im.test(robots)) fail(name, "robots.txt has a Host: line (Yandex-only; Bing's robots tester flags it as an error)")
  if (!new RegExp(`^\\s*Sitemap:\\s*${origin.replace(/[.]/g, "\\.")}/sitemap\\.xml`, "im").test(robots)) fail(name, `robots.txt has no 'Sitemap: ${origin}/sitemap.xml' line`)
  if (/user-agent:\s*\*\s*[\r\n]+(?:\s*(?:allow|crawl-delay)[^\n]*\n)*\s*disallow:\s*\/\s*$/im.test(robots)) fail(name, "robots.txt disallows the whole site for all crawlers")

  // sitemap
  const s = await get(`${origin}/sitemap.xml`)
  const xml = await s.text()
  if (s.status !== 200) fail(name, `sitemap.xml returned ${s.status}`)
  if (!/xml/i.test(s.headers.get("content-type") ?? "")) fail(name, `sitemap.xml content-type is ${s.headers.get("content-type")} (Search Console reports 'Sitemap is HTML' when a SPA fallback answers)`)
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1])
  if (locs.length === 0) fail(name, "sitemap.xml lists no URLs")
  for (const l of locs) if (!l.startsWith(origin)) fail(name, `sitemap URL is on another host: ${l}`)

  // sampled pages: 200, not noindex, self-canonical, no redirect
  for (const url of locs.slice(0, MAX_URLS_PER_SITE)) {
    const p = await get(url)
    if (p.status !== 200) { fail(name, `${url} returned ${p.status} (sitemap URLs must be 200, not redirects)`); continue }
    if (/noindex/i.test(p.headers.get("x-robots-tag") ?? "")) fail(name, `${url} sends X-Robots-Tag noindex`)
    if (!/html/i.test(p.headers.get("content-type") ?? "")) continue // PDFs etc. cannot carry meta tags
    const html = await p.text()
    if (/noindex/.test(metaRobots(html))) fail(name, `${url} has a robots noindex meta tag`)
    const linkHeader = p.headers.get("link") ?? ""
    const headerCan = (linkHeader.match(/<([^>]+)>\s*;\s*rel="?canonical"?/i) ?? [])[1]
    const can = canonicalOf(html) ?? headerCan ?? null // a Link header canonical counts too (used by the cpl SPA)
    if (!can) fail(name, `${url} has no canonical link`)
    else if (can.replace(/\/$/, "") !== url.replace(/\/$/, "")) fail(name, `${url} canonical points elsewhere: ${can}`)
  }

  // old hosts must permanently redirect to the canonical host
  for (const from of redirectFrom) {
    if (new URL(from).hostname.endsWith("mohammad-rizwan.tech") && Date.now() >= TECH_EXPIRES) continue
    const x = await get(from)
    const loc = x.headers.get("location") ?? ""
    if (![301, 308].includes(x.status)) fail(name, `${from} returned ${x.status}, expected a permanent redirect`)
    else if (!loc.startsWith(origin)) fail(name, `${from} redirects to ${loc}, expected ${origin}`)
  }
  console.log(`${failures.some((f) => f.startsWith(`[${name}]`)) ? "FAIL" : "ok  "} ${name}: ${locs.length} sitemap URLs, ${Math.min(locs.length, MAX_URLS_PER_SITE)} sampled`)
}

for (const site of SITES) {
  try { await checkSite(site) } catch (e) { fail(site.name, `check crashed: ${e.message}`) }
}
if (failures.length) {
  console.error("\nIndexing guard FAILED:\n" + failures.map((f) => ` - ${f}`).join("\n"))
  process.exit(1)
}
console.log("\nIndexing guard passed.")
