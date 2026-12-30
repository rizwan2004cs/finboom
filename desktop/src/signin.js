// Browser sign-in. The website's half and the reasoning are in src/lib/desktop/handoff.ts.
const { createServer } = require("node:http")
const { createHash, randomBytes } = require("node:crypto")

const WAIT_MS = 10 * 60 * 1000

const page = (text) =>
  `<!doctype html><meta charset="utf-8"><title>FinBoom</title><style>body{font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#1f2a37;background:#fbfcfd}@media(prefers-color-scheme:dark){body{color:#e8edf2;background:#0c0e11}}</style><p>${text}</p>`

/**
 * Opens the browser and resolves with a one-time ticket. `cancel` ends an attempt that was abandoned.
 */
function startSignIn({ base, openExternal, fetch = globalThis.fetch, waitMs = WAIT_MS }) {
  const verifier = randomBytes(32).toString("base64url")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  let cancel
  const ticket = new Promise((resolve, reject) => {
    let settled = false
    const server = createServer(async (req, res) => {
      const reply = (status, text) => {
        res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", Connection: "close" })
        res.end(page(text))
      }
      const url = new URL(req.url, "http://127.0.0.1")
      const code = url.searchParams.get("code")
      if (req.method !== "GET" || url.pathname !== "/callback" || !code) return reply(404, "Not found")
      try {
        const answer = await fetch(`${base}/api/desktop/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, verifier }),
          signal: AbortSignal.timeout(20_000),
        })
        const data = await answer.json()
        // A code that isn't ours doesn't end the attempt, so another program can't cancel a real sign-in.
        if (!answer.ok || typeof data.ticket !== "string") return reply(400, "That sign-in didn't work. Go back to FinBoom and try again.")
        reply(200, "You're signed in. You can close this tab and go back to FinBoom.")
        finish(resolve, data.ticket)
      } catch {
        reply(502, "FinBoom couldn't be reached. Check your connection and try again.")
      }
    })
    const finish = (settle, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      server.close()
      settle(value)
    }
    const timer = setTimeout(() => finish(reject, new Error("timed out")), waitMs)
    cancel = () => finish(reject, new Error("cancelled"))
    server.on("error", (err) => finish(reject, err))
    server.listen(0, "127.0.0.1", () => {
      openExternal(`${base}/desktop-auth?port=${server.address().port}&challenge=${challenge}`)
    })
  })
  return { ticket, cancel: () => cancel() }
}

module.exports = { startSignIn }
