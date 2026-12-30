"use client"

import { useState, useMemo } from "react"
import { useUser } from "@/hooks/use-auth"
import { useProfile } from "@/hooks/use-profile"
import { useOfflineQuery } from "@/hooks/use-offline-query"
import { useInsertMutation, useUpdateMutation, useDeleteMutation } from "@/hooks/use-offline-mutation"
import { useQueryClient } from "@tanstack/react-query"
import { PiggyBank, Plus, Trash2, Sparkles, Copy, Pencil, Info, ChevronLeft, ChevronRight } from "lucide-react"
import type { Budget, Transaction } from "@/lib/types"
import { EXPENSE_CATEGORIES } from "@/lib/constants"
import { isAccountMovement } from "@/lib/finance/accounts"
import { CategoryIcon } from "@/components/category-icon"
import { useAppDialog } from "@/components/app-dialog"
import { useCurrency } from "@/hooks/use-currency"
import { Tooltip } from "@/components/tooltip"

function formatMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

function formatDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export default function BudgetPage() {
  const { formatCompact: formatCurrency } = useCurrency()
  const { user } = useUser()
  const { activeProfile } = useProfile()
  const queryClient = useQueryClient()
  const { showAlert } = useAppDialog()

  const [month, setMonth] = useState(() => formatMonthKey(new Date()))
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editAmount, setEditAmount] = useState("")
  const [showAddCategory, setShowAddCategory] = useState(false)
  const [newAmount, setNewAmount] = useState("")
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [loadingAction, setLoadingAction] = useState<string | null>(null)

  // Data queries
  const { data: budgets = [], isLoading: loadingBudgets } = useOfflineQuery<Budget>(
    "budgets", user?.id, {
      filters: [
        { column: "profile_id", op: "eq", value: activeProfile?.id ?? "" },
        { column: "month", op: "eq", value: month },
      ],
      enabled: !!activeProfile,
      queryKey: [month],
    }
  )

  // Get transactions for current month to compute spend
  const startDate = `${month}-01`
  const endDate = formatDateKey(new Date(parseInt(month.slice(0, 4)), parseInt(month.slice(5, 7)), 0))

  const { data: transactions = [] } = useOfflineQuery<Transaction>(
    "transactions", user?.id, {
      filters: [
        { column: "profile_id", op: "eq", value: activeProfile?.id ?? "" },
        { column: "date", op: "gte", value: startDate },
        { column: "date", op: "lte", value: endDate },
      ],
      enabled: !!activeProfile,
      queryKey: [`budget-txns-${month}`],
    }
  )

  // Get transactions for last 3 months (for auto-suggest)
  const threeMonthsAgo = useMemo(() => {
    const d = new Date(parseInt(month.slice(0, 4)), parseInt(month.slice(5, 7)) - 4, 1)
    return formatDateKey(d)
  }, [month])

  const { data: recentTransactions = [] } = useOfflineQuery<Transaction>(
    "transactions", user?.id, {
      filters: [
        { column: "profile_id", op: "eq", value: activeProfile?.id ?? "" },
        { column: "date", op: "gte", value: threeMonthsAgo },
        { column: "date", op: "lte", value: endDate },
      ],
      enabled: !!activeProfile,
      queryKey: [`budget-recent-txns-${month}`],
    }
  )

  const insertBudget = useInsertMutation<Budget>("budgets")
  const updateBudget = useUpdateMutation<Budget>("budgets")
  const deleteBudget = useDeleteMutation("budgets")

  // Compute spending per category
  const spendByCategory = useMemo(() => {
    const map: Record<string, number> = {}
    for (const t of transactions) {
      if (t.type === "expense" && !isAccountMovement(t)) {
        map[t.category] = (map[t.category] || 0) + Number(t.amount)
      }
    }
    return map
  }, [transactions])

  const totalBudget = budgets.reduce((s, b) => s + Number(b.amount), 0)
  const totalSpent = Object.values(spendByCategory).reduce(
    (s, v) => s + v,
    0
  )

  // Only count spend on budgeted categories for the progress
  const budgetedSpent = budgets.reduce(
    (s, b) => s + (spendByCategory[b.category] || 0),
    0
  )

  const now = new Date()
  const currentMonth = formatMonthKey(now)
  const daysInMonth = new Date(parseInt(month.slice(0, 4)), parseInt(month.slice(5, 7)), 0).getDate()
  // Past months are fully elapsed, future months haven't started (YYYY-MM
  // strings compare lexicographically) — showing "Day 31 of 31" for a future
  // month implied it was already over.
  const currentDay = month === currentMonth ? now.getDate() : month < currentMonth ? daysInMonth : 0
  const overallPct = totalBudget > 0 ? Math.min((budgetedSpent / totalBudget) * 100, 100) : 0

  // Categories already budgeted
  const budgetedCategories = new Set(budgets.map(b => b.category))
  const availableCategories = EXPENSE_CATEGORIES.filter(c => !budgetedCategories.has(c.id))

  function navigateMonth(dir: -1 | 1) {
    const d = new Date(parseInt(month.slice(0, 4)), parseInt(month.slice(5, 7)) - 1 + dir, 1)
    setMonth(formatMonthKey(d))
    setShowAddCategory(false)
    setEditingId(null)
  }

  async function addBudget() {
    if (!selectedCategory || !newAmount || !activeProfile) return
    const amt = parseFloat(newAmount)
    if (isNaN(amt) || amt <= 0) return

    await insertBudget.mutateAsync({
      user_id: user!.id,
      profile_id: activeProfile.id,
      month,
      category: selectedCategory,
      amount: amt,
    })
    setSelectedCategory(null)
    setNewAmount("")
    setShowAddCategory(false)
  }

  async function saveEdit(id: string) {
    const amt = parseFloat(editAmount)
    if (isNaN(amt) || amt <= 0) return
    await updateBudget.mutateAsync({ id, data: { amount: amt } })
    setEditingId(null)
    setEditAmount("")
  }

  async function removeBudget(id: string) {
    await deleteBudget.mutateAsync(id)
  }

  async function copyFromLastMonth() {
    if (!activeProfile) return
    setLoadingAction("copy")
    try {
      const prev = new Date(parseInt(month.slice(0, 4)), parseInt(month.slice(5, 7)) - 2, 1)
      const prevMonthStr = formatMonthKey(prev)

      const { fetchTable } = await import("@/lib/offline")
      const prevBudgets = await fetchTable<Budget>("budgets", user!.id, {
        filters: [
          { column: "profile_id", op: "eq", value: activeProfile.id },
          { column: "month", op: "eq", value: prevMonthStr },
        ],
      })

      if (prevBudgets.length === 0) {
        await showAlert("No budget found for the previous month.")
        return
      }

      for (const b of prevBudgets) {
        if (!budgetedCategories.has(b.category)) {
          await insertBudget.mutateAsync({
            user_id: user!.id,
            profile_id: activeProfile.id,
            month,
            category: b.category,
            amount: b.amount,
          })
        }
      }
      queryClient.invalidateQueries({ queryKey: ["budgets"] })
    } finally {
      setLoadingAction(null)
    }
  }

  async function autoSuggest() {
    if (!activeProfile) return
    setLoadingAction("suggest")
    try {
      // Average expenses per category over the last 3 months, tracking which
      // months actually had spend so the average reflects real history.
      const byCategory: Record<string, { total: number; months: Set<string> }> = {}
      for (const t of recentTransactions) {
        if (t.type !== "expense" || isAccountMovement(t)) continue
        const tMonth = t.date.slice(0, 7)
        if (tMonth === month) continue // exclude the month being budgeted
        const entry = (byCategory[t.category] ??= { total: 0, months: new Set<string>() })
        entry.total += Number(t.amount)
        entry.months.add(tMonth)
      }

      let added = 0
      for (const [category, { total, months }] of Object.entries(byCategory)) {
        if (budgetedCategories.has(category)) continue
        // Divide by the number of months with data (1–3), not a hardcoded 3, so a
        // category seen in only one month isn't suggested at a third of its spend.
        const avg = total / Math.max(1, months.size)
        const rounded = Math.ceil(avg / 500) * 500
        if (rounded <= 0) continue
        await insertBudget.mutateAsync({
          user_id: user!.id,
          profile_id: activeProfile.id,
          month,
          category,
          amount: rounded,
        })
        added++
      }

      if (added === 0) {
        await showAlert("No spending history found to suggest from.")
      }
      queryClient.invalidateQueries({ queryKey: ["budgets"] })
    } finally {
      setLoadingAction(null)
    }
  }

  // Loading skeleton
  if (loadingBudgets || !user || !activeProfile) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="skeleton h-7 w-36 rounded-lg" />
          <div className="skeleton h-9 w-28 rounded-xl" />
        </div>
        <div className="skeleton h-28 w-full rounded-2xl" />
        {[1, 2, 3].map(i => (
          <div key={i} className="skeleton h-20 w-full rounded-2xl" />
        ))}
      </div>
    )
  }

  const monthLabel = new Date(parseInt(month.slice(0, 4)), parseInt(month.slice(5, 7)) - 1)
    .toLocaleDateString("en-IN", { month: "long", year: "numeric" })

  return (
    <div className="space-y-4" data-tour-page="budget">
      {/* Header */}
      <div className="flex items-center justify-between" data-tour-el="budget-header">
        <div>
          <h1 className="text-xl font-bold text-ink">Budget</h1>
          <p className="text-sm text-ink-44">Plan your monthly spending</p>
        </div>
        <button
          onClick={() => { setShowAddCategory(!showAddCategory); setSelectedCategory(null); setNewAmount("") }}
          className="flex items-center gap-1.5 liquid-glass-btn-primary"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Add</span>
        </button>
      </div>

      {/* Month Picker */}
      <div className="flex items-center justify-center gap-4">
        <button aria-label="Previous month" onClick={() => navigateMonth(-1)} className="p-2 rounded-xl hover:bg-surface-sunken transition">
          <ChevronLeft className="w-5 h-5 text-ink" />
        </button>
        <span className="text-sm font-semibold text-ink min-w-[140px] text-center">
          {monthLabel}
        </span>
        <button aria-label="Next month" onClick={() => navigateMonth(1)} className="p-2 rounded-xl hover:bg-surface-sunken transition">
          <ChevronRight className="w-5 h-5 text-ink" />
        </button>
      </div>

      {/* Summary Card */}
      {budgets.length > 0 && (
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm text-ink-44">
                Spent this month
              </p>
              <p className="text-lg font-bold text-ink">
                {formatCurrency(budgetedSpent)}{" "}
                <span className="text-sm font-normal text-ink-44">
                  of {formatCurrency(totalBudget)} planned
                </span>
              </p>
            </div>
            <span className="text-xs text-ink-44">
              Day {currentDay} of {daysInMonth}
            </span>
          </div>
          {/* Progress bar */}
          <div className="w-full h-2 bg-surface-sunken rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition duration-300 ${
                overallPct > 90 ? "bg-loss" : overallPct > 70 ? "bg-accent" : "bg-ink"
              }`}
              style={{ width: `${overallPct}%` }}
            />
          </div>
          {totalBudget > 0 && (
            <p className="text-xs text-ink-44 mt-2">
              {formatCurrency(Math.max(totalBudget - budgetedSpent, 0))} remaining
            </p>
          )}
        </div>
      )}

      {/* Empty State */}
      {budgets.length === 0 && (
        <div className="liquid-glass rounded-2xl p-6">
          <div className="flex items-start gap-3 bg-ink-06 rounded-xl p-4 mb-4">
            <Info className="w-5 h-5 text-ink-64 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-ink">No budget for {monthLabel}</p>
              <p className="text-xs text-ink-44 mt-0.5">
                Set spending limits per category to track where your money goes.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={autoSuggest}
              disabled={loadingAction === "suggest"}
              className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-surface-sunken text-ink text-sm font-medium hover:bg-ink-06 transition disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {loadingAction === "suggest" ? "Analyzing..." : "Auto-suggest"}
            </button>
            <button
              onClick={copyFromLastMonth}
              disabled={loadingAction === "copy"}
              className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-surface-sunken text-ink text-sm font-medium hover:bg-ink-06 transition disabled:opacity-50"
            >
              <Copy className="w-4 h-4" />
              {loadingAction === "copy" ? "Copying..." : "Copy last month"}
            </button>
          </div>
        </div>
      )}

      {/* Add Category Panel */}
      {showAddCategory && (
        <div className="liquid-glass rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-ink">Add budget category</h3>

          {/* Category chips */}
          <div className="flex flex-wrap gap-2">
            {availableCategories.map(cat => {
              const catDef = EXPENSE_CATEGORIES.find(c => c.id === cat.id)
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition ${
                    selectedCategory === cat.id
                      ? "bg-ink text-primary-foreground"
                      : "bg-surface-sunken text-ink-64 hover:text-ink dark:hover:text-primary-foreground"
                  }`}
                >
                  {catDef && <CategoryIcon name={catDef.icon} size="sm" />}
                  {cat.label}
                </button>
              )
            })}
          </div>

          {availableCategories.length === 0 && (
            <p className="text-xs text-ink-44">All categories have budgets already.</p>
          )}

          {/* Amount input */}
          {selectedCategory && (
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="Amount"
                value={newAmount}
                onChange={e => setNewAmount(e.target.value)}
                className="flex-1 px-3 py-2.5 rounded-xl bg-surface-sunken text-sm text-ink border-0 focus:outline-none focus:ring-2 focus:ring-accent/30 dark:focus:ring-white/10"
                onKeyDown={e => e.key === "Enter" && addBudget()}
                autoFocus
              />
              <button
                onClick={addBudget}
                disabled={!newAmount || insertBudget.isPending}
                className="px-4 py-2.5 rounded-xl bg-ink text-primary-foreground text-sm font-medium disabled:opacity-50"
              >
                Add
              </button>
            </div>
          )}
        </div>
      )}

      {/* Quick actions when budgets exist */}
      {budgets.length > 0 && (
        <div className="flex gap-2">
          <button
            onClick={autoSuggest}
            disabled={!!loadingAction}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-sunken text-xs font-medium text-ink-64 hover:text-ink dark:hover:text-white transition disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto-suggest
          </button>
          <button
            onClick={copyFromLastMonth}
            disabled={!!loadingAction}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-sunken text-xs font-medium text-ink-64 hover:text-ink dark:hover:text-white transition disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy last month
          </button>
        </div>
      )}

      {/* Budget Cards */}
      {budgets
        .sort((a, b) => {
          const spentA = spendByCategory[a.category] || 0
          const spentB = spendByCategory[b.category] || 0
          const pctA = Number(a.amount) > 0 ? spentA / Number(a.amount) : 0
          const pctB = Number(b.amount) > 0 ? spentB / Number(b.amount) : 0
          return pctB - pctA // highest usage first
        })
        .map(budget => {
          const cat = EXPENSE_CATEGORIES.find(c => c.id === budget.category)
          const spent = spendByCategory[budget.category] || 0
          const budgetAmt = Number(budget.amount)
          const pct = budgetAmt > 0 ? Math.min((spent / budgetAmt) * 100, 100) : 0
          const remaining = Math.max(budgetAmt - spent, 0)
          const isOver = spent > budgetAmt

          return (
            <div key={budget.id} className="liquid-glass rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-surface-sunken flex items-center justify-center">
                    {cat && <CategoryIcon name={cat.icon} size="sm" />}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {cat?.label || budget.category}
                    </p>
                    <p className="text-xs text-ink-44">{pct.toFixed(0)}% used</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {editingId === budget.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={editAmount}
                        onChange={e => setEditAmount(e.target.value)}
                        className="w-20 px-2 py-1 rounded-lg bg-surface-sunken text-xs text-ink border-0 focus:outline-none focus:ring-2 focus:ring-accent/30 dark:focus:ring-white/10"
                        onKeyDown={e => e.key === "Enter" && saveEdit(budget.id)}
                        autoFocus
                      />
                      <button
                        onClick={() => saveEdit(budget.id)}
                        className="px-2 py-1 rounded-lg bg-ink text-primary-foreground text-xs font-medium"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => { setEditingId(null); setEditAmount("") }}
                        className="px-2 py-1 rounded-lg text-xs text-ink-44"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <Tooltip label="Edit budget" side="top">
                        <button
                          onClick={() => { setEditingId(budget.id); setEditAmount(String(budget.amount)) }}
                          aria-label="Edit budget"
                          className="p-1.5 rounded-lg hover:bg-surface-sunken transition"
                        >
                          <Pencil className="w-3.5 h-3.5 text-ink-44" />
                        </button>
                      </Tooltip>
                      <Tooltip label="Delete budget" side="top">
                        <button
                          onClick={() => removeBudget(budget.id)}
                          aria-label="Delete budget"
                          className="p-1.5 rounded-lg hover:bg-surface-sunken transition"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-ink-44" />
                        </button>
                      </Tooltip>
                    </>
                  )}
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full h-1.5 bg-surface-sunken rounded-full overflow-hidden mb-2">
                <div
                  className={`h-full rounded-full transition duration-300 ${
                    isOver ? "bg-loss" : pct > 70 ? "bg-accent" : "bg-ink"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex justify-between text-xs text-ink-44">
                <span>
                  {formatCurrency(spent)} / {formatCurrency(budgetAmt)}
                </span>
                <span className={isOver ? "text-loss font-medium" : ""}>
                  {isOver
                    ? `${formatCurrency(spent - budgetAmt)} over`
                    : `${formatCurrency(remaining)} left`}
                </span>
              </div>
            </div>
          )
        })}

      {/* Empty list with budgets = 0 handled above */}
    </div>
  )
}
