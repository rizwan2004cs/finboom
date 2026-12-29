import type { Asset } from "@/lib/types"

/** Turn a class on or off in the selection. An empty selection means "all classes". */
export function toggleClass(selected: string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((c) => c !== id) : [...selected, id]
}

export function matchesClasses(selected: string[], assetClass: string): boolean {
  return selected.length === 0 || selected.includes(assetClass)
}

/** How many holdings sit in each class, for the chip counts. */
export function countByClass(assets: Pick<Asset, "asset_class">[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const a of assets) counts[a.asset_class] = (counts[a.asset_class] ?? 0) + 1
  return counts
}
