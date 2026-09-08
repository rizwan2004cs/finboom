// Runtime contrast probe. Paste-evaluated in the page by the browser driver.
//
// Static analysis cannot see computed colour: a class that looks fine in source
// can still render light-on-light once the cascade, a theme class and an
// inherited colour combine. This walks the rendered DOM and reports every
// visible text node whose contrast against its own painted background falls
// under the WCAG AA threshold for its size.
//
// Returns JSON so the driver can diff light vs dark for the same route.

(() => {
  const srgb = (v) => {
    v /= 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const parse = (c) => {
    const n = (c || "").match(/[\d.]+/g)
    if (!n) return null
    return { r: +n[0], g: +n[1], b: +n[2], a: n[3] === undefined ? 1 : +n[3] }
  }
  const lum = (c) => 0.2126 * srgb(c.r) + 0.7152 * srgb(c.g) + 0.0722 * srgb(c.b)
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  })

  // Walk ancestors until an opaque background is found, compositing translucent
  // layers on the way, which is what the eye actually sees.
  const painted = (el) => {
    let acc = null
    let node = el
    while (node) {
      const c = parse(getComputedStyle(node).backgroundColor)
      if (c && c.a > 0) {
        acc = acc ? over(acc, c) : c
        if (acc.a >= 0.999) return acc
      }
      node = node.parentElement
    }
    return acc && acc.a >= 0.999 ? acc : { r: 255, g: 255, b: 255, a: 1 }
  }

  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }

  const out = []
  document.querySelectorAll("*").forEach((el) => {
    // Only elements that render their own text.
    const text = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent.trim())
      .join(" ")
      .trim()
    if (!text) return

    const s = getComputedStyle(el)
    if (s.visibility === "hidden" || s.display === "none" || +s.opacity === 0) return
    const box = el.getBoundingClientRect()
    if (box.width < 2 || box.height < 2) return

    const fg = parse(s.color)
    if (!fg || fg.a === 0) return
    const bg = painted(el)
    const r = ratio(over(fg, bg), bg)

    const px = parseFloat(s.fontSize)
    const bold = +s.fontWeight >= 700
    // WCAG AA: 3.0 for large text (>=24px, or >=18.66px bold), else 4.5.
    const min = px >= 24 || (px >= 18.66 && bold) ? 3 : 4.5

    if (r < min) {
      out.push({
        text: text.slice(0, 44),
        ratio: +r.toFixed(2),
        min,
        px: Math.round(px),
        color: s.color,
        bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
        tag: el.tagName.toLowerCase(),
        cls: (el.className?.baseVal ?? el.className ?? "").toString().slice(0, 90),
      })
    }
  })

  out.sort((a, b) => a.ratio - b.ratio)
  return JSON.stringify({ url: location.pathname, total: out.length, worst: out.slice(0, 12) })
})()
