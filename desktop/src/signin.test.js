const test = require("node:test")
const assert = require("node:assert")
const { createHash } = require("node:crypto")
const { startSignIn } = require("./signin")

const base = "https://site.test"
function begin(exchange, waitMs) {
  let opened
  const ready = new Promise((r) => (opened = r))
  const run = startSignIn({ base, openExternal: (u) => opened(new URL(u)), fetch: exchange, waitMs })
  run.ticket.catch(() => {})
  return { run, ready }
}
const answer = (ok, body) => ({ ok, json: async () => body })

test("swaps the code and its own verifier for a ticket", async () => {
  let sent
  const { run, ready } = begin(async (url, init) => { sent = { url, ...JSON.parse(init.body) }; return answer(true, { ticket: "T" }) })
  const url = await ready
  assert.equal(url.pathname, "/desktop-auth")
  const res = await fetch(`http://127.0.0.1:${url.searchParams.get("port")}/callback?code=abc`)
  assert.equal(res.status, 200)
  assert.equal(await run.ticket, "T")
  assert.equal(sent.url, `${base}/api/desktop/exchange`)
  assert.equal(sent.code, "abc")
  assert.equal(createHash("sha256").update(sent.verifier).digest("base64url"), url.searchParams.get("challenge"))
})

test("a bad code doesn't end the attempt", async () => {
  const { run, ready } = begin(async (_u, init) => (JSON.parse(init.body).code === "good" ? answer(true, { ticket: "T" }) : answer(false, {})))
  const at = `http://127.0.0.1:${(await ready).searchParams.get("port")}`
  assert.equal((await fetch(`${at}/callback?code=bad`)).status, 400)
  assert.equal((await fetch(`${at}/other`)).status, 404)
  assert.equal((await fetch(`${at}/callback?code=good`)).status, 200)
  assert.equal(await run.ticket, "T")
})

test("can be cancelled and times out", async () => {
  const a = begin(async () => answer(false, {}))
  await a.ready
  a.run.cancel()
  await assert.rejects(a.run.ticket, /cancelled/)
  await assert.rejects(begin(async () => answer(false, {}), 30).run.ticket, /timed out/)
})
