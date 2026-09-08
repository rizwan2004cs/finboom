// Categorical chart palette for FinBoom.
//
// DESIGN.md §2 fixes the interface to one ink plus one accent, but a chart
// legitimately needs to tell several series apart. These are the only extra
// hues in the product, and they exist for data encoding, never for chrome.
//
// Built so that:
//   - The saffron accent leads, so a chart reads as part of this product.
//   - Nothing sits near --gain (#1E7A4D) or --loss (#B3243B); those stay
//     reserved for signed quantities, so a categorical slice can never be
//     mistaken for a profit or a loss.
//   - Hues are spaced far enough apart to survive the common red-green
//     deficiencies, and lightness varies as well as hue so the series stay
//     distinguishable in greyscale and for monochrome printing.
//
// Charts must still label their series directly. Colour is the secondary
// channel, never the only one.

export const CHART_SERIES = [
  "#B8560F", // saffron, the product accent
  "#2F5D7C", // slate blue
  "#7A6114", // olive gold
  "#4E4A7D", // muted indigo
  "#8A5A3B", // clay
  "#3F6E63", // teal green
  "#6B4A63", // plum
  "#54606B", // graphite
] as const

// Dark themes need more lightness to hold contrast against #0C0E11.
export const CHART_SERIES_DARK = [
  "#E0873C",
  "#6BA3C7",
  "#C7A94A",
  "#9691C9",
  "#C99070",
  "#6FB0A2",
  "#B189A6",
  "#9AA6B2",
] as const

/** Series colour by index, wrapping when a chart has more series than hues. */
export function seriesColor(index: number, dark = false): string {
  const scale = dark ? CHART_SERIES_DARK : CHART_SERIES
  return scale[index % scale.length]
}
