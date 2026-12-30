"use client"

import { useState } from "react"
import { useUser } from "@/hooks/use-auth"
import { useProfile } from "@/hooks/use-profile"
import { insertRow, updateRow } from "@/lib/offline"
import { X, Loader2 } from "lucide-react"
import { ASSET_CLASSES, CURRENCIES } from "@/lib/constants"
import type { Asset } from "@/lib/types"
import { CustomSelect } from "@/components/custom-select"
import { useCurrency } from "@/hooks/use-currency"

interface Props {
  asset?: Asset | null
  onClose: () => void
  onSave: () => void
}

export function AddAssetModal({ asset, onClose, onSave }: Props) {
  const { user } = useUser()
  const { activeProfile } = useProfile()
  const { toINR } = useCurrency()
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: asset?.name || "",
    asset_class: asset?.asset_class || "stocks",
    current_value: asset?.current_value?.toString() || "",
    invested_value: asset?.invested_value?.toString() || "",
    currency: asset?.currency || "INR",
    units: asset?.units?.toString() || "",
    notes: asset?.notes || "",
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!user || !activeProfile) return
    setSaving(true)

    // Normalise to INR on save. The rest of the app aggregates assuming every
    // amount is INR, so storing a foreign-currency figure verbatim would inflate
    // or deflate net worth. We convert using current rates and persist as INR.
    const enteredCurrent = parseFloat(form.current_value) || 0
    const enteredInvested = parseFloat(form.invested_value) || 0
    const data = {
      user_id: user.id,
      profile_id: activeProfile.id,
      name: form.name,
      asset_class: form.asset_class,
      current_value: toINR(enteredCurrent, form.currency),
      invested_value: toINR(enteredInvested, form.currency),
      currency: "INR",
      units: form.units ? parseFloat(form.units) : null,
      notes: form.notes || null,
      updated_at: new Date().toISOString(),
    }

    if (asset) {
      await updateRow("assets", asset.id, data)
    } else {
      await insertRow("assets", data)
    }

    setSaving(false)
    onSave()
  }

  return (
    <div className="fixed inset-0 z-60 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-md glass-elevated rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar">
        {/* Handle bar for mobile */}
        <div className="sm:hidden flex justify-center pt-3">
          <div className="w-10 h-1 rounded-full bg-black/[0.08] dark:bg-white/20" />
        </div>
        
        <div className="flex items-center justify-between p-5 border-b border-black/[0.04] dark:border-white/[0.06]">
          <h2 className="text-lg font-bold text-ink">
            {asset ? "Edit Asset" : "Add Asset"}
          </h2>
          <button aria-label="Close" onClick={onClose} className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition">
            <X className="w-5 h-5 text-ink-64" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 pb-8 sm:pb-5 space-y-4">
          {/* Name */}
          <div>
            <label className="text-sm font-medium text-ink">Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Reliance Industries"
              className="mt-1 w-full px-4 py-3 rounded-xl bg-surface-sunken border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>

          {/* Asset Class */}
          <div>
            <label className="text-sm font-medium text-ink">Asset Class</label>
            <CustomSelect
              value={form.asset_class}
              onChange={(val) => setForm(prev => ({ ...prev, asset_class: val }))}
              options={ASSET_CLASSES.map(cls => ({ value: cls.id, label: cls.label }))}
              className="mt-1"
            />
          </div>

          {/* Values */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-ink">Current Value</label>
              <input
                type="number"
                required
                step="0.01"
                value={form.current_value}
                onChange={(e) => setForm(prev => ({ ...prev, current_value: e.target.value }))}
                placeholder="0"
                className="mt-1 w-full px-4 py-3 rounded-xl bg-surface-sunken border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-ink">Invested Value</label>
              <input
                type="number"
                step="0.01"
                value={form.invested_value}
                onChange={(e) => setForm(prev => ({ ...prev, invested_value: e.target.value }))}
                placeholder="0"
                className="mt-1 w-full px-4 py-3 rounded-xl bg-surface-sunken border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>
          </div>

          {/* Currency & Units */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-ink">Currency</label>
              <CustomSelect
                value={form.currency}
                onChange={(val) => setForm(prev => ({ ...prev, currency: val }))}
                options={CURRENCIES.map(c => ({ value: c.code, label: `${c.symbol} ${c.code}` }))}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-ink">Units (optional)</label>
              <input
                type="number"
                step="0.0001"
                value={form.units}
                onChange={(e) => setForm(prev => ({ ...prev, units: e.target.value }))}
                placeholder="e.g. 100"
                className="mt-1 w-full px-4 py-3 rounded-xl bg-surface-sunken border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="text-sm font-medium text-ink">Notes (optional)</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm(prev => ({ ...prev, notes: e.target.value }))}
              placeholder="Any additional details..."
              rows={2}
              className="mt-1 w-full px-4 py-3 rounded-xl bg-surface-sunken border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30 resize-none"
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-ink text-primary-foreground font-medium hover:opacity-90 transition disabled:opacity-50"
          >
            {saving ? <><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Saving...</> : asset ? "Update Asset" : "Add Asset"}
          </button>
        </form>
      </div>
    </div>
  )
}
