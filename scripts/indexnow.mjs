// Submit every URL in the live sitemap to IndexNow (Bing, Yandex, Naver, Seznam).
// Usage: node scripts/indexnow.mjs [https://finboom.mohammad-rizwan.com]
import { readdirSync } from "node:fs"

const site = (process.argv[2] || process.env.NEXT_PUBLIC_SITE_URL || "https://finboom.mohammad-rizwan.com").replace(/\/$/, "")
const keyFile = readdirSync("public").find((f) => /^[0-9a-f]{32}\.txt$/.test(f))
if (!keyFile) throw new Error("No IndexNow key file found in public/")
const key = keyFile.replace(/\.txt$/, "")

const xml = await (await fetch(`${site}/sitemap.xml`)).text()
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
if (urls.length === 0) throw new Error("Sitemap has no URLs")

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/${key}.txt`, urlList: urls }),
})
console.log(`IndexNow: submitted ${urls.length} URLs, HTTP ${res.status}`)
