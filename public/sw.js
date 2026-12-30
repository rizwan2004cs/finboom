/// <reference lib="webworker" />

/**
 * FinBoom Service Worker
 * - Precaches the app shell (HTML, CSS, JS, fonts)
 * - Network-first for API/data, cache-first for static assets
 * - Offline fallback for navigation requests
 */

const SW_VERSION = "mtvkwo5d"
const CACHE_STATIC = `finboom-static-${SW_VERSION}`
const CACHE_PAGES = `finboom-pages-${SW_VERSION}`

// Pages saved at install, with the files they need. Never trimmed.
const CACHE_SHELL = `finboom-shell-${SW_VERSION}`

const KNOWN_CACHES = [CACHE_STATIC, CACHE_PAGES, CACHE_SHELL]
const MAX_STATIC_ENTRIES = 150

/** @type {ServiceWorkerGlobalScope} */
const sw = /** @type {any} */ (self)

// Static assets to precache
const PRECACHE_URLS = [
  "/dashboard",
  "/dashboard/assets",
  "/dashboard/liabilities",
  "/dashboard/transactions",
  "/dashboard/goals",
  "/dashboard/health",
  "/dashboard/snapshots",
  "/dashboard/profiles",
  "/dashboard/settings",
  "/dashboard/parties",
  "/dashboard/more",
  "/manifest.json",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg",
]

// The styles, scripts and fonts a page's HTML points to. A saved page is
// useless without them: it opens as plain unstyled text.
function assetsIn(html) {
  return [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+\.(?:css|js|woff2)/g) ?? [])]
}

async function saveAssets(cache, html) {
  await Promise.all(
    assetsIn(html).map(async (path) => {
      if (await cache.match(path)) return
      const response = (await caches.match(path)) ?? (await fetch(path))
      if (!response.ok) throw new Error(`${response.status} ${path}`)
      await cache.put(path, response)
    })
  )
}

// Install: precache core assets, DON'T skipWaiting yet (let the app decide)
sw.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_SHELL).then(async (cache) => {
      for (const url of PRECACHE_URLS) {
        try {
          const response = await fetch(url)
          // A redirect means signed out: that is the login page, not this one
          if (!response.ok || response.redirected) continue
          const isPage = response.headers.get("content-type")?.includes("text/html")
          // Files first, so a page is only ever saved complete
          if (isPage) await saveAssets(cache, await response.clone().text())
          await cache.put(url, response)
        } catch {
          console.warn(`[sw] Failed to precache: ${url}`)
        }
      }
    })
  )
})

// Activate: clean ALL old caches from previous versions, then claim clients
sw.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !KNOWN_CACHES.includes(key))
          .map((key) => {
            console.log(`[sw] Deleting old cache: ${key}`)
            return caches.delete(key)
          })
      )
    ).then(() => sw.clients.claim())
  )
})

// Fetch strategies
sw.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)

  // Skip non-GET requests
  if (request.method !== "GET") return

  // Skip Clerk auth requests and Supabase API requests (handled by IndexedDB layer)
  if (url.hostname.includes("clerk") || url.hostname.includes("supabase")) return

  // Skip chrome-extension and other non-http(s) requests
  if (!url.protocol.startsWith("http")) return

  // Navigation requests: network-first with offline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache a clone of successful navigation responses
          if (response.ok && !response.redirected) {
            const page = response.clone()
            const html = response.clone()
            event.waitUntil(
              caches
                .open(CACHE_PAGES)
                .then(async (cache) => {
                  await saveAssets(cache, await html.text())
                  await cache.put(request, page)
                })
                .catch(() => {}) // the older complete copy stays
            )
          }
          return response
        })
        .catch(async () => {
          // Try exact URL first
          const visited = await caches.open(CACHE_PAGES)
          const cached = (await visited.match(request)) ?? (await caches.match(request))
          if (cached) return cached
          // For any /dashboard route, serve the cached dashboard shell
          // Next.js client-side routing will handle the correct page
          if (url.pathname.startsWith("/dashboard")) {
            const shell = await caches.match("/dashboard")
            if (shell) return shell
          }
          // Try any cached page as last resort
          const pages = await caches.open(CACHE_PAGES)
          const pageKeys = (await pages.keys()).filter((key) => !key.url.includes("/_next/"))
          if (pageKeys.length > 0) {
            const fallback = await pages.match(pageKeys[0])
            if (fallback) return fallback
          }
          // Final fallback: minimal offline page
          return new Response(
            `<!DOCTYPE html>
            <html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
            <title>FinBoom - Offline</title>
            <style>
              body{font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#0a0a0a;color:#fff}
              .c{text-align:center}.c h1{font-size:2rem;margin-bottom:0.5rem}.c p{opacity:0.6;margin-bottom:1.5rem}
              .c button{background:#34c759;color:#fff;border:none;padding:12px 24px;border-radius:12px;font-size:1rem;cursor:pointer}
            </style></head><body>
            <div class="c"><h1>You're offline</h1><p>Open the app online once to enable offline mode</p>
            <button onclick="location.reload()">Retry</button></div></body></html>`,
            { headers: { "Content-Type": "text/html" } }
          )
        })
    )
    return
  }

  // Static assets (JS, CSS, fonts, images): stale-while-revalidate
  if (
    url.pathname.startsWith("/_next/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".woff") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg")
  ) {
    event.respondWith(
      caches.open(CACHE_STATIC).then(async (cache) => {
        const cached = await caches.match(request)
        // These never change under the same name, so a saved copy is final
        if (cached && url.pathname.startsWith("/_next/static/")) return cached
        const fetchPromise = fetch(request)
          .then((response) => {
            if (response.ok) {
              cache.put(request, response.clone())
              // Trim cache to prevent unbounded growth
              trimCache(cache, MAX_STATIC_ENTRIES)
            }
            return response
          })
          .catch(() => cached)

        return cached || fetchPromise
      })
    )
    return
  }
})

// Keep cache size bounded
async function trimCache(cache, max) {
  const keys = await cache.keys()
  if (keys.length > max) {
    // Delete oldest entries (first in list)
    const toDelete = keys.slice(0, keys.length - max)
    await Promise.all(toDelete.map((k) => cache.delete(k)))
  }
}

// Listen for messages from the app
sw.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    sw.skipWaiting()
  }
})

// ============================================================
// PUSH NOTIFICATIONS
// ============================================================
sw.addEventListener("push", (event) => {
  if (!event.data) return

  let payload
  try {
    payload = event.data.json()
  } catch {
    payload = { title: "FinBoom", body: event.data.text() }
  }

  const options = {
    body: payload.body || "",
    icon: payload.icon || "/icons/icon-192.svg",
    badge: payload.badge || "/icons/icon-192.svg",
    data: payload.data || { url: "/dashboard" },
    vibrate: [100, 50, 100],
    tag: payload.tag || "finboom-notification",
    renotify: true,
  }

  event.waitUntil(sw.registration.showNotification(payload.title || "FinBoom", options))
})

sw.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = event.notification.data?.url || "/dashboard"

  event.waitUntil(
    sw.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      // Focus existing window if open
      for (const client of clients) {
        if (client.url.includes(url) && "focus" in client) {
          return client.focus()
        }
      }
      // Otherwise open a new window
      return sw.clients.openWindow(url)
    })
  )
})
