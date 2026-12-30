"use client"

import { useMemo, useState } from "react"
import { useUser } from "@/hooks/use-auth"
import { useProfile } from "@/hooks/use-profile"
import { useOfflineQuery } from "@/hooks/use-offline-query"
import { useInsertMutation, useUpdateMutation } from "@/hooks/use-offline-mutation"
import { useAccounts } from "@/hooks/use-accounts"
import { Shield, Heart, AlertTriangle, CheckCircle, Info } from "lucide-react"
import type { HealthCheck, Asset, Liability, Goal, Transaction } from "@/lib/types"
import {
  EMERGENCY_FUND_TARGET_MONTHS,
  averageMonthlyCashflow,
  computeWealthCheck,
  emergencyFundMonths,
  type WealthDimension,
} from "@/lib/finance/wealth-check"
import { useCurrency } from "@/hooks/use-currency"

// One form per profile. Without the key, switching to a profile that has no record would keep the last
// profile's values and record id, and Save would overwrite that profile's record.
export default function HealthPage() {
  const { activeProfile } = useProfile()
  return <HealthForm key={activeProfile?.id} />
}

function HealthForm() {
  const { user } = useUser()
  // Amounts are stored in INR (the app-wide canonical currency) while the
  // inputs are labeled in the display currency — so convert() on the way into
  // the field and toINR() on the way out. Identity when display currency is INR.
  const { formatCompact, symbol: currencySymbol, currency, toINR, convert } = useCurrency()
  const displayAmount = (inr: number) => (inr ? Math.round(convert(inr) * 100) / 100 : "")
  const [health, setHealth] = useState<HealthCheck & { id?: string }>({
    has_term_insurance: false,
    term_insurance_cover: 0,
    has_health_insurance: false,
    health_insurance_cover: 0,
    emergency_fund_months: 0,
    monthly_expenses: 0,
  })

  const { activeProfile } = useProfile()
  const pf = activeProfile ? [{ column: "profile_id", op: "eq" as const, value: activeProfile.id }] : undefined
  const { data: txData = [] } = useOfflineQuery<Transaction>("transactions", user?.id, { filters: pf, enabled: !!activeProfile })
  const { data: assets = [] } = useOfflineQuery<Asset>("assets", user?.id, { filters: pf, enabled: !!activeProfile })
  const { data: liabilities = [] } = useOfflineQuery<Liability>("liabilities", user?.id, { filters: pf, enabled: !!activeProfile })
  const { data: goals = [] } = useOfflineQuery<Goal>("goals", user?.id, { filters: pf, enabled: !!activeProfile })
  const { accounts } = useAccounts()

  // Persist through the same offline-first layer as the rest of the app
  // (Supabase + IndexedDB + sync queue) so saves survive reloads and offline
  // use, with the error/success surfaced via toast instead of failing silently.
  // Scoped per profile so each family member keeps their own health record.
  const { data: healthRows = [], isLoading: loading } =
    useOfflineQuery<HealthCheck & { id: string }>("health_checks", user?.id, { filters: pf, enabled: !!activeProfile })
  const healthData = healthRows[0]

  const insertHealth = useInsertMutation<HealthCheck & { id: string }>("health_checks", {
    successMessage: "Health check saved",
    errorMessage: "Couldn't save your health check. Please try again.",
  })
  const updateHealth = useUpdateMutation<HealthCheck & { id: string }>("health_checks", {
    successMessage: "Health check saved",
    errorMessage: "Couldn't save your health check. Please try again.",
  })
  const saving = insertHealth.isPending || updateHealth.isPending

  // Sync the fetched row into the editable form state. Done during render
  // (React's "adjust state when a prop changes" pattern) rather than in an
  // effect, so the first paint already shows the saved values.
  const [syncedRow, setSyncedRow] = useState<typeof healthData | undefined>(undefined)
  if (healthData && healthData !== syncedRow) {
    setSyncedRow(healthData)
    setHealth(healthData)
  }

  // Average income over the last 6 calendar months (same window and month
  // bucketing as the Wealth Check savings dimension).
  const monthlyIncome = useMemo(() => averageMonthlyCashflow(txData, "income"), [txData])

  async function saveHealth() {
    if (!user || !activeProfile) return
    const payload: Record<string, unknown> = {
      user_id: user.id,
      profile_id: activeProfile.id,
      has_term_insurance: health.has_term_insurance,
      term_insurance_cover: health.term_insurance_cover,
      has_health_insurance: health.has_health_insurance,
      health_insurance_cover: health.health_insurance_cover,
      emergency_fund_months: health.emergency_fund_months,
      monthly_expenses: health.monthly_expenses,
      updated_at: new Date().toISOString(),
    }

    if (health.id) {
      await updateHealth.mutateAsync({ id: health.id, data: payload })
    } else {
      const res = await insertHealth.mutateAsync(payload)
      if (res?.data?.id) setHealth(prev => ({ ...prev, id: res.data!.id }))
    }
  }

  // Calculate scores
  const annualIncome = monthlyIncome * 12
  const idealTermCover = annualIncome * 10 // 10x annual income
  const idealHealthCover = Math.max(500000, annualIncome * 0.5) // 50% of annual or 5L min

  // Without an income estimate we can't judge term-cover adequacy, so score 0
  // ("unknown") rather than dividing by a 1-rupee floor that always yields 100%.
  const termScore = health.has_term_insurance && idealTermCover > 0
    ? Math.min(100, (health.term_insurance_cover / idealTermCover) * 100)
    : 0
  const healthScore = health.has_health_insurance
    ? Math.min(100, (health.health_insurance_cover / Math.max(idealHealthCover, 1)) * 100)
    : 0

  const wealthCheck = useMemo(
    () => computeWealthCheck({ assets, liabilities, transactions: txData, goals, health, monthlyIncome, accounts }),
    [assets, liabilities, txData, goals, health, monthlyIncome, accounts]
  )
  // The emergency-fund card shares the Wealth Check dimension so both agree:
  // months come from live cash & bank balances whenever accounts exist.
  const emergencyDim = wealthCheck.dimensions.find((d) => d.key === "emergency")
  const emergencyScore = emergencyDim?.score ?? 0
  const fund = useMemo(
    () => emergencyFundMonths({ health, accounts, transactions: txData }),
    [health, accounts, txData]
  )
  const fundDerived = fund.source === "derived"
  const overallScore = Math.round((termScore + healthScore + emergencyScore) / 3)
  const wealthCheckActions = useMemo(
    () =>
      wealthCheck.dimensions
        .filter((d) => d.action)
        .sort((a, b) => a.score - b.score)
        .slice(0, 3),
    [wealthCheck]
  )

  function getScoreBg(score: number) {
    if (score >= 80) return "bg-gain"
    if (score >= 45) return "bg-accent"
    return "bg-loss"
  }

  function getScoreIcon(score: number) {
    if (score >= 80) return <CheckCircle className="w-5 h-5 text-ink" />
    if (score >= 50) return <AlertTriangle className="w-5 h-5 text-ink-64" />
    return <AlertTriangle className="w-5 h-5 text-ink-44" />
  }

  if (loading || !user || !activeProfile) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-7 w-32 rounded-lg" />
        <div className="liquid-glass rounded-2xl p-5 space-y-4">
          <div className="skeleton h-6 w-40 rounded-lg" />
          <div className="grid grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="space-y-2">
                <div className="skeleton h-4 w-24 rounded-lg" />
                <div className="skeleton h-6 w-16 rounded-lg" />
              </div>
            ))}
          </div>
        </div>
        <div className="liquid-glass rounded-2xl p-5 space-y-3">
          <div className="skeleton h-5 w-36 rounded-lg" />
          <div className="skeleton h-3 w-full rounded-lg" />
          <div className="skeleton h-3 w-3/4 rounded-lg" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4" data-tour-page="health">
      {/* Header */}
      <div data-tour-el="health-header">
        <h1 className="text-xl font-bold text-ink">Financial Health Check</h1>
        <p className="text-sm text-ink-44">Are you financially protected?</p>
      </div>

      {/* Wealth Check Score */}
      <div className="liquid-glass rounded-2xl p-6">
        <div className="flex items-center gap-5">
          {/* The instrument. A hairline track, one ramped arc, and the score
              set in mono so it reads as a measured value, not a headline. */}
          <div className="relative w-28 h-28 shrink-0">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="42" fill="none" stroke="var(--ink-12)" strokeWidth="5" />
              <circle
                cx="50" cy="50" r="42" fill="none"
                stroke={scoreVar(wealthCheck.score)}
                strokeWidth="5"
                strokeDasharray={`${(wealthCheck.score / 100) * 263.9} 263.9`}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="font-mono tnum text-[30px] leading-none tracking-tight"
                style={{ color: scoreVar(wealthCheck.score) }}
              >
                {wealthCheck.score}
              </span>
              <span className="font-mono tnum text-[10px] text-ink-44 mt-1">/ 100</span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="label-mono">Wealth Check</p>
            <p className="text-[24px] font-semibold tracking-tight text-ink mt-1">{wealthCheck.grade}</p>
            <p className="text-xs text-ink-44 mt-0.5">Allocation, protection, tax, debt, savings &amp; goals</p>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {wealthCheck.dimensions.map((d) => (
            <WealthDimensionRow key={d.key} dim={d} />
          ))}
        </div>
      </div>

      {/* Essentials Cards */}
      <div className="space-y-3">
        {/* Term Insurance */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center">
              <Shield className="w-5 h-5 text-ink" strokeWidth={1.5} />
            </div>
            <div className="flex-1">
              <p className="font-semibold text-ink">Term Insurance</p>
              <p className="text-xs text-ink-44">Recommended: 10x annual income</p>
            </div>
            {getScoreIcon(termScore)}
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={health.has_term_insurance}
                onChange={(e) => setHealth(prev => ({ ...prev, has_term_insurance: e.target.checked }))}
                className="w-5 h-5 rounded-lg border-black/[0.08] text-ink focus:ring-accent/30"
              />
              <span className="text-sm text-ink">I have term insurance</span>
            </label>

            {health.has_term_insurance && (
              <div>
                <label className="text-xs text-ink-44">Cover Amount ({currencySymbol})</label>
                <input
                  type="number"
                  value={displayAmount(health.term_insurance_cover)}
                  onChange={(e) => setHealth(prev => ({ ...prev, term_insurance_cover: toINR(Number(e.target.value), currency) }))}
                  placeholder="e.g. 10000000"
                  className="mt-1 w-full px-4 py-2.5 rounded-xl bg-ink-06 border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                {idealTermCover > 0 && (
                  <p className="text-xs text-ink-44 mt-1">
                    Ideal: {formatCompact(idealTermCover)} (10x your estimated income)
                  </p>
                )}
              </div>
            )}

            <div className="h-2 bg-ink-06 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${getScoreBg(termScore)}`} style={{ width: `${termScore}%` }} />
            </div>
          </div>
        </div>

        {/* Health Insurance */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center">
              <Heart className="w-5 h-5 text-ink" strokeWidth={1.5} />
            </div>
            <div className="flex-1">
              <p className="font-semibold text-ink">Health Insurance</p>
              <p className="text-xs text-ink-44">Min {formatCompact(500000)} or 50% of annual income</p>
            </div>
            {getScoreIcon(healthScore)}
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={health.has_health_insurance}
                onChange={(e) => setHealth(prev => ({ ...prev, has_health_insurance: e.target.checked }))}
                className="w-5 h-5 rounded-lg border-black/[0.08] text-ink focus:ring-accent/30"
              />
              <span className="text-sm text-ink">I have health insurance</span>
            </label>

            {health.has_health_insurance && (
              <div>
                <label className="text-xs text-ink-44">Cover Amount ({currencySymbol})</label>
                <input
                  type="number"
                  value={displayAmount(health.health_insurance_cover)}
                  onChange={(e) => setHealth(prev => ({ ...prev, health_insurance_cover: toINR(Number(e.target.value), currency) }))}
                  placeholder="e.g. 500000"
                  className="mt-1 w-full px-4 py-2.5 rounded-xl bg-ink-06 border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
            )}

            <div className="h-2 bg-ink-06 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${getScoreBg(healthScore)}`} style={{ width: `${healthScore}%` }} />
            </div>
          </div>
        </div>

        {/* Emergency Fund */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-ink" strokeWidth={1.5} />
            </div>
            <div className="flex-1">
              <p className="font-semibold text-ink">Emergency Fund</p>
              <p className="text-xs text-ink-44">Recommended: 6 months of expenses</p>
            </div>
            {getScoreIcon(emergencyScore)}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-ink-44">Monthly Expenses ({currencySymbol})</label>
                <input
                  type="number"
                  value={displayAmount(health.monthly_expenses)}
                  onChange={(e) => setHealth(prev => ({ ...prev, monthly_expenses: toINR(Number(e.target.value), currency) }))}
                  placeholder="e.g. 50000"
                  className="mt-1 w-full px-4 py-2.5 rounded-xl bg-ink-06 border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
              <div>
                <label className="text-xs text-ink-44">
                  {fundDerived ? "Months Saved (from Cash & Bank)" : "Months Saved"}
                </label>
                <input
                  type="number"
                  step="0.5"
                  readOnly={fundDerived}
                  value={fundDerived ? Math.round(fund.months * 10) / 10 : health.emergency_fund_months || ""}
                  onChange={(e) => {
                    if (fundDerived) return
                    setHealth(prev => ({ ...prev, emergency_fund_months: Number(e.target.value) }))
                  }}
                  placeholder="e.g. 3"
                  className={`mt-1 w-full px-4 py-2.5 rounded-xl bg-ink-06 border-0 text-sm text-ink placeholder:text-ink-44 focus:outline-none focus:ring-2 focus:ring-accent/30 ${fundDerived ? "opacity-70 cursor-default" : ""}`}
                />
              </div>
            </div>

            {fundDerived ? (
              <p className="text-xs text-ink-44 flex items-center gap-1">
                <Info className="w-3 h-3" />
                Cash &amp; bank {formatCompact(fund.cashAndBank)} ÷ {formatCompact(fund.monthlyExpense)}/month
                {!health.monthly_expenses && " (6-month average)"}: you need {formatCompact(fund.monthlyExpense * EMERGENCY_FUND_TARGET_MONTHS)} for {EMERGENCY_FUND_TARGET_MONTHS} months
              </p>
            ) : health.monthly_expenses > 0 && (
              <p className="text-xs text-ink-44 flex items-center gap-1">
                <Info className="w-3 h-3" />
                You need {formatCompact(health.monthly_expenses * EMERGENCY_FUND_TARGET_MONTHS)} for {EMERGENCY_FUND_TARGET_MONTHS} months
              </p>
            )}

            <div className="h-2 bg-ink-06 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${getScoreBg(emergencyScore)}`} style={{ width: `${emergencyScore}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Save Button */}
      <button
        onClick={saveHealth}
        disabled={saving}
        className="w-full liquid-glass-btn-primary disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save Health Check"}
      </button>

      {/* Wealth Check actions */}
      {wealthCheckActions.length > 0 && (
        <div className="liquid-glass rounded-2xl p-5">
          <h3 className="font-semibold text-ink mb-3">Top actions to raise your score</h3>
          <ul className="space-y-2.5">
            {wealthCheckActions.map((a) => (
              <li key={a.key} className="flex items-start gap-2 text-sm text-ink-64">
                <span className="text-ink-44 mt-0.5">•</span>
                <span><span className="font-medium text-ink">{a.label}:</span> {a.action}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Recommendations */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-3 flex items-center gap-2">
          Recommendations
        </h3>
        <ul className="space-y-2.5">
          {!health.has_term_insurance && (
            <li className="flex items-start gap-2 text-sm text-ink-64">
              <span className="text-ink-44 mt-0.5">•</span>
              Get term insurance immediately. Cover should be at least 10x your annual income.
            </li>
          )}
          {health.has_term_insurance && termScore < 80 && (
            <li className="flex items-start gap-2 text-sm text-ink-64">
              <span className="text-ink-44 mt-0.5">•</span>
              Consider increasing your term cover to at least {formatCompact(idealTermCover)}.
            </li>
          )}
          {!health.has_health_insurance && (
            <li className="flex items-start gap-2 text-sm text-ink-64">
              <span className="text-ink-44 mt-0.5">•</span>
              Get health insurance with at least {formatCompact(500000)} cover. Medical costs are rising rapidly.
            </li>
          )}
          {emergencyDim?.action && (
            <li className="flex items-start gap-2 text-sm text-ink-64">
              <span className="text-ink-44 mt-0.5">•</span>
              {emergencyDim.action}
            </li>
          )}
          {overallScore >= 80 && (
            <li className="flex items-start gap-2 text-sm text-ink-64">
              <span className="text-ink mt-0.5">•</span>
              You&apos;re doing great! Consider reviewing your coverage annually.
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}

// DESIGN.md §2 status ramp. Reads the live CSS custom properties so the
// gauge tracks the theme instead of pinning a light-mode hex.
function scoreVar(score: number): string {
  if (score >= 80) return "var(--gain)"
  if (score >= 45) return "var(--accent)"
  return "var(--loss)"
}

const STATUS_BAR: Record<WealthDimension["status"], string> = {
  strong: "bg-gain",
  fair: "bg-accent",
  weak: "bg-loss",
}

const STATUS_TEXT: Record<WealthDimension["status"], string> = {
  strong: "text-gain",
  fair: "text-accent",
  weak: "text-loss",
}

function WealthDimensionRow({ dim }: Readonly<{ dim: WealthDimension }>) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink">{dim.label}</span>
        <span className={`font-mono tnum text-[13px] ${STATUS_TEXT[dim.status]}`}>{dim.score}</span>
      </div>
      <div className="mt-1.5 h-1.5 bg-ink-06 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${STATUS_BAR[dim.status]}`} style={{ width: `${dim.score}%` }} />
      </div>
      <p className="mt-1 text-xs text-ink-44">{dim.detail}</p>
    </div>
  )
}
