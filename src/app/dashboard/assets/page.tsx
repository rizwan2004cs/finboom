"use client"

import { Suspense, useEffect, useState } from "react"
import { useUser } from "@/hooks/use-auth"
import { useProfile } from "@/hooks/use-profile"
import { useSearchParams } from "next/navigation"
import { useOfflineQuery } from "@/hooks/use-offline-query"
import { useDeleteMutation } from "@/hooks/use-offline-mutation"
import { deleteRow } from "@/lib/offline"
import { useQueryClient } from "@tanstack/react-query"
import { Plus, Search, Trash2, Edit2, Upload, ArrowDown, ArrowUp } from "lucide-react"
import type { Asset } from "@/lib/types"
import { ASSET_CLASSES } from "@/lib/constants"
import { CategoryIcon } from "@/components/category-icon"
import { useAppDialog } from "@/components/app-dialog"
import { AddAssetModal } from "@/components/modals/add-asset-modal"
import { ImportModal } from "@/components/modals/import-modal"
import { CustomSelect } from "@/components/custom-select"
import { PortfolioAnalytics } from "@/components/portfolio-analytics"
import { useCurrency } from "@/hooks/use-currency"
import { countByClass, matchesClasses, toggleClass } from "@/lib/finance/asset-filter"
import { ASSET_SORT_OPTIONS, defaultSortDir, sortAssets, type AssetSortKey, type SortDir } from "@/lib/finance/sort-assets"

export default function AssetsPageWrapper() {
  return (
    <Suspense fallback={<div className="space-y-4">{[1,2,3].map(i => <div key={i} className="h-20 liquid-glass rounded-2xl animate-pulse" />)}</div>}>
      <AssetsPage />
    </Suspense>
  )
}

function AssetsPage() {
  const { formatCompact: formatCurrency } = useCurrency()
  const { user } = useUser()
  const { activeProfile } = useProfile()
  const searchParams = useSearchParams()
  const [showAddModal, setShowAddModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [editAsset, setEditAsset] = useState<Asset | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  // Selected asset classes; empty means all of them.
  const [filterClasses, setFilterClasses] = useState<string[]>([])
  const [clearing, setClearing] = useState(false)
  const [sortKey, setSortKey] = useState<AssetSortKey>("value")
  const [sortDir, setSortDir] = useState<SortDir>("desc")

  const pf = activeProfile ? [{ column: "profile_id", op: "eq" as const, value: activeProfile.id }] : undefined
  const { data: assets = [], isLoading: loading } = useOfflineQuery<Asset>(
    "assets", user?.id, {
      order: { column: "current_value", ascending: false },
      filters: pf,
      enabled: !!activeProfile,
    }
  )
  const deleteMut = useDeleteMutation("assets")
  const queryClient = useQueryClient()

  useEffect(() => {
    if (searchParams.get("action") === "add") setShowAddModal(true)
    if (searchParams.get("action") === "import") setShowImportModal(true)
  }, [searchParams])

  const { showConfirm } = useAppDialog()

  async function deleteAsset(id: string) {
    await showConfirm("Delete this asset?", {
      destructive: true,
      onConfirm: async () => { await deleteMut.mutateAsync(id) },
    })
  }

  // Bulk delete is offered only with exactly one class selected, so one tap can never wipe several.
  const singleClass = filterClasses.length === 1 ? filterClasses[0] : null

  async function clearCategory() {
    if (!singleClass) return
    const cls = ASSET_CLASSES.find(c => c.id === singleClass)
    const categoryAssets = assets.filter(a => a.asset_class === singleClass)
    if (!categoryAssets.length) return
    await showConfirm(`Delete all ${categoryAssets.length} assets in "${cls?.label || singleClass}"? This cannot be undone.`, {
      destructive: true,
      onConfirm: async () => {
        for (const asset of categoryAssets) {
          await deleteRow("assets", asset.id)
        }
        queryClient.invalidateQueries({ queryKey: ["assets"] })
      },
    })
  }

  const filtered = sortAssets(
    assets.filter(a => {
      const matchesSearch = a.name.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesClass = matchesClasses(filterClasses, a.asset_class)
      return matchesSearch && matchesClass
    }),
    sortKey,
    sortDir,
  )

  const classCounts = countByClass(assets)
  // Only the classes you actually hold, in the app's usual order, plus any unknown class from old data.
  const heldClasses = [
    ...ASSET_CLASSES.filter(c => classCounts[c.id]),
    ...Object.keys(classCounts).filter(id => !ASSET_CLASSES.some(c => c.id === id)).map(id => ({ id, label: id })),
  ]

  const totalValue = filtered.reduce((sum, a) => sum + Number(a.current_value), 0)
  const totalInvested = filtered.reduce((sum, a) => sum + Number(a.invested_value), 0)
  const totalGain = totalValue - totalInvested
  const gainPercent = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0

  if (loading || !user || !activeProfile) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="skeleton h-7 w-32 rounded-lg" />
          <div className="flex gap-2">
            <div className="skeleton h-9 w-24 rounded-xl" />
            <div className="skeleton h-9 w-24 rounded-xl" />
          </div>
        </div>
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="liquid-glass rounded-2xl p-4 flex items-center gap-4">
            <div className="skeleton h-10 w-10 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-32 rounded-lg" />
              <div className="skeleton h-3 w-20 rounded-lg" />
            </div>
            <div className="skeleton h-5 w-20 rounded-lg" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4" data-tour-page="assets">
      {/* Header */}
      <div className="flex items-center justify-between" data-tour-el="assets-header">
        <div>
          <h1 className="text-xl font-bold text-ink">Assets</h1>
          <p className="text-sm text-ink-64">{assets.length} investments tracked</p>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Import"
            onClick={() => setShowImportModal(true)}
            className="p-2.5 rounded-xl bg-surface-sunken text-ink hover:bg-ink-06 transition"
          >
            <Upload className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 liquid-glass-btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Add Asset</span>
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-3 gap-3">
        <div className="liquid-glass rounded-2xl p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-64 font-semibold">Total Value</p>
          <p className="text-lg font-bold text-ink mt-0.5">{formatCurrency(totalValue)}</p>
        </div>
        <div className="liquid-glass rounded-2xl p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-64 font-semibold">Invested</p>
          <p className="text-lg font-bold text-ink mt-0.5">{formatCurrency(totalInvested)}</p>
        </div>
        <div className="liquid-glass rounded-2xl p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-64 font-semibold">Gain/Loss</p>
          <p className="text-lg font-bold text-ink mt-0.5">
            {totalGain >= 0 ? "+" : ""}{gainPercent.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Portfolio analysis */}
      {assets.length >= 2 && <PortfolioAnalytics assets={assets} />}

      {/* Search & Filter */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-64" />
          <input
            type="text"
            placeholder="Search assets..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-surface-sunken dark:bg-white/10 border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30 dark:focus:ring-white/20"
          />
        </div>
      </div>

      {/* Class filter: toggle any combination of the classes you hold. "All" clears the selection. */}
      <div
        role="group"
        aria-label="Asset classes"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {[
          { id: "__all", label: "All", count: assets.length, active: filterClasses.length === 0, onClick: () => setFilterClasses([]) },
          ...heldClasses.map(c => ({
            id: c.id, label: c.label, count: classCounts[c.id], active: filterClasses.includes(c.id),
            onClick: () => setFilterClasses(prev => toggleClass(prev, c.id)),
          })),
        ].map(chip => (
          <button
            key={chip.id}
            type="button"
            onClick={chip.onClick}
            aria-pressed={chip.active}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition ${
              chip.active ? "bg-ink text-surface" : "bg-surface-sunken text-ink-64 hover:text-ink"
            }`}
          >
            {chip.label}
            <span className={`text-xs ${chip.active ? "opacity-70" : "text-ink-44"}`}>{chip.count}</span>
          </button>
        ))}
        {singleClass && (
          <button
            type="button"
            onClick={clearCategory}
            disabled={clearing}
            className="ml-auto flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-loss-wash px-3.5 text-sm font-medium text-loss transition hover:bg-loss-wash disabled:opacity-50 dark:hover:bg-loss/20"
            title={`Delete all ${ASSET_CLASSES.find(c => c.id === singleClass)?.label} assets`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{clearing ? "Clearing..." : "Clear all"}</span>
          </button>
        )}
      </div>

      {/* Sort: its own row so it never squeezes the search box on a phone */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-ink-64 shrink-0">Sort by</span>
        <CustomSelect
          value={sortKey}
          onChange={(val) => { const k = val as AssetSortKey; setSortKey(k); setSortDir(defaultSortDir(k)) }}
          options={ASSET_SORT_OPTIONS}
          className="min-w-0 flex-1 sm:w-52 sm:flex-none"
        />
        <button
          type="button"
          onClick={() => setSortDir(d => (d === "asc" ? "desc" : "asc"))}
          aria-label={sortDir === "asc" ? "Ascending. Switch to descending" : "Descending. Switch to ascending"}
          title={sortDir === "asc" ? "Ascending" : "Descending"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-sunken text-ink transition hover:bg-surface"
        >
          {sortDir === "asc" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
        </button>
      </div>

      {/* Asset List */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="liquid-glass rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-surface flex items-center justify-center mx-auto mb-3">
              <Search className="w-6 h-6 text-ink-44" strokeWidth={1.5} />
            </div>
            <p className="font-medium text-ink">No assets yet</p>
            <p className="text-sm text-ink-64 mt-1">Add your first investment to get started</p>
            <button
              onClick={() => setShowAddModal(true)}
              className="mt-4 liquid-glass-btn-primary"
            >
              Add Asset
            </button>
          </div>
        ) : (
          filtered.map((asset) => {
            const cls = ASSET_CLASSES.find(c => c.id === asset.asset_class)
            const gain = Number(asset.current_value) - Number(asset.invested_value)
            const gainPct = Number(asset.invested_value) > 0 
              ? (gain / Number(asset.invested_value)) * 100 
              : 0
            return (
              <div key={asset.id} className="liquid-glass rounded-2xl p-4 transition">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center">
                    <CategoryIcon name={cls?.icon || "MoreHorizontal"} className="w-4.5 h-4.5 text-ink" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-ink truncate">{asset.name}</p>
                    <p className="text-xs text-ink-64 font-medium">{cls?.label || asset.asset_class}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-ink">{formatCurrency(Number(asset.current_value))}</p>
                    <p className="text-xs font-medium text-ink-64">
                      {gain >= 0 ? "+" : ""}{gainPct.toFixed(1)}%
                    </p>
                  </div>
                  <div className="flex gap-1 ml-2">
                    <button
                      onClick={() => setEditAsset(asset)}
                      aria-label={`Edit ${asset.name}`}
                      className="p-1.5 rounded-lg hover:bg-surface-sunken transition"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-ink-44" />
                    </button>
                    <button
                      onClick={() => deleteAsset(asset.id)}
                      aria-label={`Delete ${asset.name}`}
                      className="p-1.5 rounded-lg hover:bg-surface-sunken transition"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-ink-44" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Modals */}
      {(showAddModal || editAsset) && (
        <AddAssetModal
          asset={editAsset}
          onClose={() => { setShowAddModal(false); setEditAsset(null) }}
          onSave={() => { setShowAddModal(false); setEditAsset(null); queryClient.invalidateQueries({ queryKey: ["assets"] }) }}
        />
      )}
      {showImportModal && (
        <ImportModal
          onClose={() => setShowImportModal(false)}
          onImport={() => { setShowImportModal(false); queryClient.invalidateQueries({ queryKey: ["assets"] }) }}
        />
      )}
    </div>
  )
}
