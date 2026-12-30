const test = require("node:test")
const assert = require("node:assert")
const { classify } = require("./links")
const base = "https://finboom.mohammad-rizwan.com"

test("links go where they should", () => {
  const cases = {
    [`${base}/dashboard/assets`]: "app",
    [`${base}/`]: "home",
    [`${base}/desktop-auth/start`]: "signin",
    "https://accounts.google.com/o/oauth2/auth?x=1": "signin",
    "https://clerk.finboom.mohammad-rizwan.com/v1/x": "app",
    "https://finboom.mohammad-rizwan.com.evil.com/": "browser",
    "http://finboom.mohammad-rizwan.com/dashboard": "browser",
    "https://x.clerk.accounts.dev/v1/client/handshake": "browser",
    "https://mohammad-rizwan.com": "browser",
    "mailto:a@b.c": "browser",
    "file:///etc/passwd": "block",
    "javascript:alert(1)": "block",
    "smb://host/share": "block",
    "not a url": "block",
  }
  for (const [url, want] of Object.entries(cases)) assert.equal(classify(url, base), want, url)
})

test("the development login service opens only in development", () => {
  assert.equal(classify("https://x.clerk.accounts.dev/v1/client/handshake", "http://localhost:3000"), "app")
})
