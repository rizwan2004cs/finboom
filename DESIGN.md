# FinBoom — Design System

> **World: The Ledger Instrument.**
> Flat paper, one slate ink, mono numerals, hairline rules. Nothing floats, nothing glows, nothing frosts.

Product truth lives in [`PRODUCT.md`](./PRODUCT.md). This file owns durable visual decisions. Change it deliberately; do not drift from it in a component.

---

## 1. Why this world

The audience is an Indian investor who already reads precise financial documents every month: a CAS statement, a broker contract note, an EPF passbook, a Mint or FT column. Those artifacts share a grammar — ruled rows, aligned figures, ink on paper, no ornament — and that grammar signals *this number is accurate* better than any interface effect can.

FinBoom's mechanism is **one honest number assembled from scattered evidence**. The design job is to make that number feel audited. So the interface behaves like a well-set ledger crossed with an instrument panel: the data is the design, and the chrome gets out of its way.

**Anti-reference — what this replaces.** The previous look was "iOS 26 Liquid Glass + Huashu-Design": translucent frosted cards, 24px backdrop blur, specular highlights, a film-grain overlay on `body::after`, five-stop mesh gradients, `card-3d` perspective lift, and Inter. It is the house style of every AI-generated dashboard. It is evidence of what FinBoom is, never authority over what it becomes. Do not reintroduce any of it.

---

## 2. Color

### The one-ink rule

There is **one ink**. Every grey in the product is that ink at a lower alpha — never a second hue. This is the single most load-bearing rule here; it is what makes a dense screen read as one document instead of a pile of components.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#FBFCFD` | `#0C0E11` | Page ground |
| `--surface` | `#FFFFFF` | `#14171B` | Cards, sheets, rows |
| `--ink` | `#1E2A36` | `#E8EDF2` | Primary text, primary buttons |
| `--ink-64` | ink @ 64% | ink @ 64% | Secondary text, labels |
| `--ink-44` | ink @ 44% | ink @ 44% | Tertiary text, placeholders |
| `--ink-26` | ink @ 26% | ink @ 26% | Disabled, icon rest |
| `--ink-12` | ink @ 12% | ink @ 12% | **Hairline borders** |
| `--ink-06` | ink @ 6% | ink @ 6% | Wash, hover, zebra |

`--ink-44` is the **floor for any text**; never put real content below it.

**The token names are tiers, not literal alphas.** The alpha needed to clear
WCAG AA differs per theme, so each theme carries its own ramp:

| Tier | Light α | on `#FFFFFF` | Dark α | on `#14171B` |
|---|---|---|---|---|
| `--ink-64` | 0.78 | **7.2:1** | 0.74 | **8.8:1** |
| `--ink-44` | 0.68 | **5.2:1** | 0.56 | **5.5:1** |

`--ink-26`, `--ink-12` and `--ink-06` are non-text (disabled state, hairline,
wash) and are exempt from the text floor.

Do not assume a ratio: measure it. `scripts/contrast-probe.js` walks the
rendered DOM, composites translucent layers the way the eye sees them, and
reports every text node under its AA threshold. Run it in **both** themes.

### Accent — exactly one

`--accent: #B8560F` (saffron / burnt terracotta), dark `#E0873C`.

One accent, whole product. It marks **brand, active navigation, focus rings, and the Wealth Check arc**. It never encodes gain or loss.

Chosen because taste-skill's own rotation list names *"Terracotta + Slate: warm rust against cool grey"*, it carries a genuine Indian marigold/saffron reading, and it sits far from both the AI-purple default and the semantic pair below.

### Semantic — reserved, never decorative

| Token | Light | Dark | Meaning |
|---|---|---|---|
| `--gain` | `#1E7A4D` | `#3DBE81` | Profit, surplus, on-track |
| `--loss` | `#B3243B` | `#F2637E` | Loss, overspend, overdue |

`--loss` is deliberately **crimson, not orange**, so it never collides with the saffron accent. Gain/loss appear only on real signed quantities. A red button is destructive; a red number is a loss. Nothing else may use them.

### The status ramp — scores only

A 0–100 judgment (the Wealth Check score and its seven dimensions) is the one
place a three-stop ramp is allowed, because the score *is* a verdict:

| Status | Token | Threshold |
|---|---|---|
| Strong | `--gain` | ≥ 80 |
| Fair | `--accent` | 45–79 |
| Weak | `--loss` | < 45 |

This is the only exception to "accent never encodes judgment", and it is
confined to Wealth Check. The numeral and the grade word always appear beside
the ramp, so the colour is reinforcement and never the sole signal.

### Colour carries meaning, never mood

A colour is applied to a **fact**, not to a field. Before colouring a number,
ask what it asserts:

- A **receivable** is a balance you are owed, not a profit. It is ink.
- An **upcoming due** is a schedule, not a loss. It is ink.
- **Zero is never semantic.** `₹0` of anything renders in ink, never in gain
  or loss — zero upcoming dues is good news, and painting it red is mood.
- Only a **signed change** (profit, loss, surplus, overspend) earns gain/loss.

Raw Tailwind colour scales (`text-green-600`, `bg-amber-500`, …) are banned in
app code. The product has exactly three meanings and they are tokens.

> **Never** encode gain/loss by color alone — always pair with a sign (`+` / `−`) or an arrow. Roughly 1 in 12 Indian men are red-green colorblind.

---

## 3. Type

Three faces, each with one job.

| Role | Face | Rule |
|---|---|---|
| Display + UI | **Geist** | `tracking-tight` at display sizes, `-0.011em` at body |
| **All numerals** | **Geist Mono** | `font-variant-numeric: tabular-nums`, always |
| Long-form reading | **Source Serif 4** | `/blog` article body **only** |

**Inter, JetBrains Mono and Playfair Display are removed.** Inter is taste-skill's discouraged default; Playfair is a display face that was being used at body size.

### The mono numeral rule

Every rupee amount, percentage, date, quantity and ticker is set in Geist Mono with tabular figures. This is non-negotiable and it is the product's signature: figures in a column align on the decimal, and a changing value does not reflow its neighbours. Use `.tnum` or `font-mono`.

Labels — column heads, stat captions, section eyebrows — are also mono, `11px`, `uppercase`, `tracking-[0.08em]`, at `--ink-44`.

> **Eyebrow budget (taste-skill):** max 1 uppercase eyebrow per 3 sections on public pages. The dashboard is exempt — there they are column headers, which is what mono caps are actually for.

### Scale

`52 / 40 / 32 / 24 / 20 / 17 / 15 / 13 / 11`. Display sizes take `leading-none` to `leading-[1.05]`; body takes `1.6`; the article column is the prose measure (720px, about 80 characters at 17px); prose, images, diagrams and callouts share its edges.

---

## 4. Shape, surface, depth

**Radius is locked to one documented scale.** Retuned centrally in `@theme`, so existing utility classes inherit it:

| Element | Radius |
|---|---|
| Cards, sheets, modals | `10px` |
| Inputs, buttons, rows | `8px` |
| Chips, pills, avatars | full |

**There is no elevation system.** Depth is communicated by a `1px --ink-12` hairline and by whitespace. Not by shadow, not by blur, not by transform.

Banned outright, permanently:

- `backdrop-filter` / `-webkit-backdrop-filter` in any form
- Frosted or translucent card backgrounds
- Mesh gradients, radial-gradient atmospheres, the film-grain overlay
- `shadow-lg` / `shadow-xl` / any ambient drop shadow on a card
- `card-3d`, perspective lift, hover translate on a card
- Purple/violet gradients, glow effects

The **only** permitted shadow is on a true overlay that floats above the page — dropdown, popover, toast, modal — and it is tinted with the ink hue, never pure black.

Use a card only when elevation communicates real hierarchy. Otherwise group with a hairline or with space. On dense data screens, prefer ruled rows over card grids.

---

## 5. Motion

Governed by Emil Kowalski's rules. Motion earns its place or it is removed.

```css
--ease-out:    cubic-bezier(0.23, 1, 0.32, 1);    /* enter, exit */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);   /* on-screen movement */
--dur-press: 120ms;  --dur-fast: 160ms;
--dur-base:  200ms;  --dur-slow: 260ms;
```

**Hard rules**

1. **Never `transition: all`.** Name the properties. Animate only `transform`, `opacity`, `color`, `border-color`, `background-color`.
2. **Never `ease-in`** on UI. It delays the first frame — exactly where the eye is.
3. **Nothing over 300ms** in the product. Modals and drawers may reach 260ms.
4. **Never animate from `scale(0)`.** Enter from `scale(0.97)` + `opacity: 0`.
5. **Every pressable gets `:active { transform: scale(0.97) }`.**
6. **Popovers scale from their trigger** (`transform-origin: var(--transform-origin)`). Modals stay centered.
7. **Hover effects live behind** `@media (hover: hover) and (pointer: fine)`.
8. **Frequency gate.** Seen 100+ times a day (nav, tab switch, keyboard action) → no animation. Occasional (modal, toast, sheet) → standard. Rare (onboarding, milestone) → may delight.

### No fade-in on first paint

Content renders at full opacity immediately. Mount-gated `opacity: 0 → 1` page reveals and scroll-triggered content fades are **banned** — they are the "loading lag" that makes an otherwise clean site feel broken, and they cost real LCP.

Skeletons match the final layout's shape and pulse gently; no infinite shimmer sweep. `prefers-reduced-motion` keeps opacity and color, drops all movement.

---

## 6. States

Every interactive surface ships all five: **rest, hover, active, focus, disabled** — plus **loading, empty and error** for every data view.

- **Focus** is always visible: `2px --accent` ring at `2px` offset. Never remove the outline without replacing it.
- **Empty states** say what the screen is for and how to fill it, with the action inline. Never a bare "No data".
- **Errors** sit inline beneath the field. Toasts are for transient confirmations only.
- **Labels sit above inputs.** Placeholder is never a label.
- **Touch targets** are 44×44 minimum.

---

## 7. Rupee and locale

- Store in INR; display in the user's chosen currency.
- Indian grouping (`1,23,456`) and Lakh/Crore compaction, always mono.
- The `₹` is set at `--ink-44` next to a full-ink figure, so the number leads.
- Never truncate a rupee figure to fit — reduce type scale or wrap the label instead.

---

## 8. Pre-flight

Ship nothing that fails these:

- [ ] No `backdrop-filter`, glass, mesh gradient or grain anywhere
- [ ] No `transition: all`; no `ease-in`; nothing over 300ms
- [ ] One accent only; gain/loss never decorative; never color-only signal
- [ ] Every numeral is mono + tabular
- [ ] One radius scale; no card shadows
- [ ] Every text colour ≥ `--ink-44`; contrast ≥ 4.5:1
- [ ] Every button's label is readable on its own background, one line at desktop
- [ ] Every pressable has `:active`; every focusable has a visible ring
- [ ] Both themes checked; no colour defined only inside a dark block
- [ ] No em-dashes in UI copy
- [ ] No horizontal body scroll at 320px; wide tables scroll in their own container
