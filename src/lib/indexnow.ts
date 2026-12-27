import { SITE_URL } from "@/lib/site"

// IndexNow tells Bing (and the other IndexNow engines: Yandex, Naver, Seznam) that
// a URL is new or changed, so it is crawled in minutes instead of days. The key is
// public by design: it is also served at /<key>.txt so engines can verify the host.
export const INDEXNOW_KEY = process.env.INDEXNOW_KEY || "f0d81de04cc6a661e9ee4ce15bb90167"
const ENDPOINT = "https://api.indexnow.org/indexnow"

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number }>

/**
 * Best-effort ping. Never throws: a failed ping must not fail a blog publish.
 * Only pings from a real production deployment, never from local dev or previews.
 */
export async function pingIndexNow(
  paths: string[],
  opts: { fetchImpl?: FetchLike; siteUrl?: string; force?: boolean } = {},
): Promise<{ sent: boolean; status?: number }> {
  const siteUrl = (opts.siteUrl ?? SITE_URL).replace(/\/$/, "")
  if (!opts.force && process.env.VERCEL_ENV !== "production") return { sent: false }
  const host = new URL(siteUrl).host
  const urlList = paths
    .map((p) => (p.startsWith("http") ? p : `${siteUrl}${p.startsWith("/") ? p : `/${p}`}`))
    .filter((u) => new URL(u).host === host)
  if (urlList.length === 0) return { sent: false }

  const doFetch: FetchLike = opts.fetchImpl ?? ((url, init) => fetch(url, init))
  try {
    const res = await doFetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key: INDEXNOW_KEY,
        keyLocation: `${siteUrl}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
    })
    return { sent: true, status: res.status }
  } catch {
    return { sent: false }
  }
}
