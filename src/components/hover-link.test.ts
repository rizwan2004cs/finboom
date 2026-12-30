import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

const src = join(__dirname, "..")
const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."))
const using = (text: RegExp) => files.filter((f) => text.test(readFileSync(join(src, f), "utf8")))

// Both rules guard the hosting limit: see the notification loop of December 2026.
it("links preload only when wanted, through HoverLink", () => {
  expect(using(/from ["']next\/link["']/)).toEqual([join("components", "hover-link.tsx")])
})

it("effects never depend on the whole user object in files that call our server", () => {
  const callsServer = using(/fetch\(\s*["'`]\/api\//)
  expect(using(/\},\s*\[[^\]]*\buser\b(?![?.\w])[^\]]*\]\)/).filter((f) => callsServer.includes(f))).toEqual([])
})
