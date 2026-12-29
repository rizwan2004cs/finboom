import type { Asset } from "@/lib/types"

export type AssetSortKey = "value" | "invested" | "returns" | "returns_pct" | "name"
export type SortDir = "asc" | "desc"

export const ASSET_SORT_OPTIONS: { value: AssetSortKey; label: string }[] = [
  { value: "value", label: "Current value" },
  { value: "invested", label: "Invested amount" },
  { value: "returns", label: "Returns (amount)" },
  { value: "returns_pct", label: "Returns (%)" },
  { value: "name", label: "Name" },
]

/** The direction people expect first for each key: biggest first for money, A to Z for names. */
export function defaultSortDir(key: AssetSortKey): SortDir {
  return key === "name" ? "asc" : "desc"
}

const n = (v: unknown) => Number(v) || 0

/** Return on invested money, as a percentage. Null when nothing was invested (so it has no %). */
export function returnsPct(a: Pick<Asset, "current_value" | "invested_value">): number | null {
  const invested = n(a.invested_value)
  return invested > 0 ? ((n(a.current_value) - invested) / invested) * 100 : null
}

/**
 * A sorted copy of the assets. Ties keep their original order. Holdings with no percentage (no
 * invested amount) go last whichever way the list is sorted, so they never crowd the top.
 */
export function sortAssets(assets: Asset[], key: AssetSortKey, dir: SortDir): Asset[] {
  const sign = dir === "asc" ? 1 : -1
  const value = (a: Asset): number | null => {
    switch (key) {
      case "value": return n(a.current_value)
      case "invested": return n(a.invested_value)
      case "returns": return n(a.current_value) - n(a.invested_value)
      case "returns_pct": return returnsPct(a)
      default: return null
    }
  }
  return assets
    .map((asset, index) => ({ asset, index }))
    .sort((x, y) => {
      if (key === "name") {
        const c = x.asset.name.localeCompare(y.asset.name, undefined, { sensitivity: "base", numeric: true })
        return c !== 0 ? c * sign : x.index - y.index
      }
      const vx = value(x.asset)
      const vy = value(y.asset)
      if (vx === null && vy === null) return x.index - y.index
      if (vx === null) return 1
      if (vy === null) return -1
      return vx !== vy ? (vx - vy) * sign : x.index - y.index
    })
    .map((x) => x.asset)
}
