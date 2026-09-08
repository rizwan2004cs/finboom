#!/usr/bin/env node
// Design pre-flight audit for FinBoom.
//
// Encodes DESIGN.md §8 plus the rules from the three design skills that can be
// checked mechanically:
//   - Impeccable   : flat surfaces, one radius scale, no elevation system
//   - taste-skill  : em-dash ban, one accent, placeholder-as-label
//   - Emil         : no `transition: all`, no ease-in, nothing over 300ms,
//                    no scale(0) entries, hover behind a pointer query
//
// Run: node scripts/design-audit.mjs [--json]
// Exits 1 when any BLOCKER is found, so it can gate CI.

import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative, extname } from "node:path"

const ROOT = process.cwd()
const SRC = join(ROOT, "src")
const AS_JSON = process.argv.includes("--json")

// Surfaces where a rule legitimately does not apply.
const EMAIL = /^src\/emails\//
const CSS_SYSTEM = /^src\/app\/globals\.css$/
// API routes are mostly LLM prompt strings and standalone transactional HTML,
// neither of which is app UI copy governed by the design system.
const API = /^src\/app\/api\//
const isComment = (l) => /^\s*(\/\/|\*|\/\*)/.test(l)
// CSS block comments indent their body without a leading marker.
const CSS_DOC = (l, f) => /\.css$/.test(f) && !/[{};]/.test(l)

const RULES = [
  {
    id: "glass",
    level: "BLOCKER",
    rule: "No backdrop-filter / frosted glass (DESIGN.md §4)",
    why: "Glass is the retired world. Depth comes from a hairline and whitespace.",
    test: (l) => /backdrop-blur|backdrop-filter/.test(l),
  },
  {
    id: "transition-all",
    level: "BLOCKER",
    rule: "Never `transition: all` (Emil rule 1)",
    why: "Animates layout properties off the GPU and retargets unpredictably. Name the properties.",
    test: (l) => /transition-all|transition:\s*all/.test(l),
  },
  {
    id: "ease-in",
    level: "BLOCKER",
    rule: "Never ease-in on UI (Emil rule 2)",
    why: "Delays the first frame, exactly where the eye is. Use ease-out.",
    test: (l) => /\bease-in\b(?!-out)/.test(l),
  },
  {
    id: "scale-zero",
    level: "BLOCKER",
    rule: "Never animate from scale(0) (Emil rule 4)",
    why: "Nothing in the real world appears from nothing. Enter from scale(0.97).",
    test: (l, f) => !CSS_SYSTEM.test(f) && !isComment(l) && /scale\(0\)|\bscale-0\b/.test(l),
  },
  {
    id: "slow-motion",
    level: "WARN",
    rule: "UI motion stays under 300ms (Emil rule 3)",
    why: "Anything slower reads as lag.",
    test: (l) => /duration-\[?([4-9]\d{2}|\d{4,})/.test(l),
  },
  {
    id: "ai-purple",
    level: "BLOCKER",
    rule: "No AI-purple gradients (taste-skill 4.2)",
    why: "The single most recognisable generated-UI tell.",
    test: (l) =>
      /(from|via|to)-(purple|violet|indigo|fuchsia)-/.test(l),
  },
  {
    id: "mesh",
    level: "BLOCKER",
    rule: "No mesh/atmosphere gradients (DESIGN.md §4)",
    why: "Flat paper ground only.",
    test: (l, f) => !CSS_SYSTEM.test(f) && /\bmesh-bg\b|\bcard-3d\b/.test(l),
  },
  {
    id: "legacy-palette",
    level: "BLOCKER",
    rule: "Use the ink ramp, not retired hex literals (DESIGN.md §2)",
    why: "One ink at varied alpha is what makes a dense screen read as one document.",
    test: (l, f) =>
      !EMAIL.test(f) &&
      !API.test(f) &&
      !CSS_SYSTEM.test(f) &&
      !isComment(l) &&
      /#1d1d1f|#86868b|#6e6e73|#f5f5f7|#2c2c2e|#3a3a3c|#e8e8ed|#1c1c1e|#e5e5ea|#38383a/i.test(l),
  },
  {
    id: "inverting-fg",
    level: "BLOCKER",
    rule: "`bg-ink` needs `text-primary-foreground` (DESIGN.md §2)",
    why: "--ink inverts per theme. A fixed text-white on it is white-on-light in dark mode, an invisible button.",
    test: (l) => /\bbg-ink\b/.test(l) && /\btext-white\b/.test(l),
  },
  {
    id: "raw-palette",
    level: "BLOCKER",
    rule: "No raw Tailwind colour scales (DESIGN.md §2)",
    why: "Colour must carry meaning, not mood. The product has exactly three: gain, loss, accent.",
    test: (l, f) =>
      !EMAIL.test(f) &&
      !isComment(l) &&
      /\b(text|bg|border|ring|from|via|to)-(red|rose|pink|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia)-[0-9]{2,3}\b/.test(l),
  },
  {
    id: "non-inverting",
    level: "BLOCKER",
    rule: "No fixed bg-white / bg-black (DESIGN.md §2)",
    why: "They do not invert, so ink text on them is invisible in the other theme. Use bg-surface / bg-ink.",
    test: (l, f) =>
      !EMAIL.test(f) && !CSS_SYSTEM.test(f) && !isComment(l) && /\bbg-(white|black)\b(?!\/|\\)/.test(l),
  },
  {
    id: "em-dash",
    level: "WARN",
    rule: "No em-dashes in UI copy (taste-skill 9.G)",
    why: "taste-skill calls this the single most-violated AI tell.",
    test: (l, f) => !EMAIL.test(f) && !API.test(f) && !isComment(l) && !CSS_DOC(l, f) && /—/.test(l),
  },
  {
    id: "raw-hover",
    level: "WARN",
    rule: "Transform hover belongs behind (hover:hover) (Emil)",
    why: "Touch devices fire hover on tap, causing stuck states.",
    test: (l) =>
      /(?<!fine:)(?<!fine:group-)\bhover:(scale-|-translate-y)/.test(
        l.replace(/fine:group-hover:/g, "FINE_OK:").replace(/fine:hover:/g, "FINE_OK:")
      ),
  },
]

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if ([".tsx", ".ts", ".css"].includes(extname(p))) out.push(p)
  }
  return out
}

const findings = []
for (const file of walk(SRC)) {
  const rel = relative(ROOT, file)
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const r of RULES) {
        if (r.test(line, rel)) {
          findings.push({
            file: rel,
            line: i + 1,
            id: r.id,
            level: r.level,
            rule: r.rule,
            why: r.why,
            snippet: line.trim().slice(0, 100),
          })
        }
      }
    })
}

if (AS_JSON) {
  console.log(JSON.stringify(findings, null, 2))
  process.exit(findings.some((f) => f.level === "BLOCKER") ? 1 : 0)
}

const byRule = new Map()
for (const f of findings) {
  if (!byRule.has(f.id)) byRule.set(f.id, [])
  byRule.get(f.id).push(f)
}

const blockers = findings.filter((f) => f.level === "BLOCKER").length
const warns = findings.length - blockers

console.log("\nFinBoom design pre-flight\n" + "=".repeat(60))
if (findings.length === 0) {
  console.log("\n  CLEAN. All pre-flight rules pass.\n")
  process.exit(0)
}

const groups = [...byRule.values()].sort((a, b) =>
  a[0].level === b[0].level ? b.length - a.length : a[0].level === "BLOCKER" ? -1 : 1
)

for (const group of groups) {
  const r = group[0]
  console.log(`\n[${r.level}] ${r.rule}  (${group.length})`)
  console.log(`  ${r.why}`)
  for (const f of group.slice(0, 6)) console.log(`    ${f.file}:${f.line}  ${f.snippet}`)
  if (group.length > 6) console.log(`    ... and ${group.length - 6} more`)
}

console.log("\n" + "=".repeat(60))
console.log(`  ${blockers} blocker(s), ${warns} warning(s)\n`)
process.exit(blockers > 0 ? 1 : 0)
