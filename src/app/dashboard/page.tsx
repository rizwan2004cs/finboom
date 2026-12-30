"use client"

import { useUser } from "@/hooks/use-auth"
import { useProfile } from "@/hooks/use-profile"
import { useOfflineQuery } from "@/hooks/use-offline-query"
import { TrendingUp, TrendingDown, Wallet, CreditCard, Target, ArrowUpRight, Plus, Receipt, Camera, Download, HandCoins, Clock, Repeat, Banknote, Landmark } from "lucide-react"
import Link from "@/components/hover-link"
import { NetWorthChart } from "@/components/charts/net-worth-chart"
import { AllocationChart } from "@/components/charts/allocation-chart"
import { SpendingChart } from "@/components/charts/spending-chart"
import type { Asset, Liability, Goal, Snapshot, PartyTransaction, Transaction, Sip } from "@/lib/types"
import { ASSET_CLASSES } from "@/lib/constants"
import { goalProgressPct } from "@/lib/finance/goals"
import { todayLocalISO } from "@/lib/utils"
import { useCurrency } from "@/hooks/use-currency"
import { useSipPayments } from "@/hooks/use-sip-payments"
import { useAccounts } from "@/hooks/use-accounts"
import { accountBalance, cashAndBankAccounts, summarizeCards } from "@/lib/finance/accounts"
import { computeNetWorth } from "@/lib/finance/net-worth"
import { netWorthComparableTo } from "@/lib/finance/net-worth-baseline"
import { partyNetBalances, receivableDueInWindow } from "@/lib/finance/parties"
import { sipStatusForMonth, sipsDueRestOfMonth } from "@/lib/finance/monthly-cashflow"

export default function DashboardPage() {
  const { formatCurrency } = useCurrency()
  const { user } = useUser()
  const { activeProfile } = useProfile()

  const pf = activeProfile ? [{ column: "profile_id", op: "eq" as const, value: activeProfile.id }] : undefined

  const { data: assets = [], isLoading: loadingAssets } = useOfflineQuery<Asset>(
    "assets", user?.id, { filters: pf, enabled: !!activeProfile }
  )
  const { data: liabilities = [], isLoading: loadingLiabilities } = useOfflineQuery<Liability>(
    "liabilities", user?.id, { filters: pf, enabled: !!activeProfile }
  )
  const { data: goals = [], isLoading: loadingGoals } = useOfflineQuery<Goal>(
    "goals", user?.id, { filters: pf, enabled: !!activeProfile }
  )
  const { data: snapshots = [] } = useOfflineQuery<Snapshot>(
    "snapshots", user?.id, {
      // Newest first so we get the LATEST 12 snapshots (ascending returned the
      // oldest 12, making the trend and "% from last month" use a stale baseline).
      order: { column: "snapshot_date", ascending: false },
      limit: 12,
      filters: pf,
      enabled: !!activeProfile,
    }
  )
  const { data: partyTransactions = [] } = useOfflineQuery<PartyTransaction>(
    "party_transactions", user?.id, { enabled: !!activeProfile }
  )
  const { data: transactions = [], isLoading: loadingTransactions } = useOfflineQuery<Transaction>(
    "transactions", user?.id, { filters: pf, enabled: !!activeProfile }
  )
  const { data: sips = [] } = useOfflineQuery<Sip>(
    "sips", user?.id, { filters: pf, enabled: !!activeProfile }
  )
  const { data: sipPayments = [] } = useSipPayments(user?.id)
  const { accounts } = useAccounts()

  const loading = loadingAssets || loadingLiabilities || loadingGoals || loadingTransactions || !user || !activeProfile

  // One formula for every screen — see lib/finance/net-worth.ts.
  const wealth = computeNetWorth({ assets, liabilities, accounts, transactions })
  const { totalAssets, totalLiabilities, netWorth } = wealth
  const cardSummary = summarizeCards(accounts, transactions)
  
  // Snapshots arrive newest-first; present oldest→newest for the chart.
  const orderedSnapshots = [...snapshots].reverse()
  // "Last month" baseline = the most recent snapshot dated before the current
  // month (skipping-the-latest-by-position used the wrong baseline whenever no
  // snapshot existed for this month yet). Divide by |prev| so an improving
  // negative net worth doesn't render as a decline.
  const currentMonthKey = todayLocalISO().slice(0, 7)
  const prevSnapshot = snapshots.find(s => (s.snapshot_date || "").slice(0, 7) < currentMonthKey) ?? null
  const prevNetWorth = prevSnapshot ? Number(prevSnapshot.net_worth) : 0
  // Older snapshots stored investments − loans; compare like-for-like.
  const comparableNetWorth = netWorthComparableTo(wealth, prevSnapshot)
  const netWorthChange = prevNetWorth !== 0 ? ((comparableNetWorth - prevNetWorth) / Math.abs(prevNetWorth)) * 100 : 0

  // Party rows carry no profile_id; scope them through the linked transaction,
  // which does. Legacy rows without a link belong to no profile in particular,
  // so they stay counted here and the cards say so.
  const profileTxIds = new Set(transactions.map(t => t.id))
  const profilePartyTransactions = partyTransactions.filter(
    tx => !tx.linked_transaction_id || profileTxIds.has(tx.linked_transaction_id)
  )
  const hasUnscopedPartyRows = profilePartyTransactions.some(tx => !tx.linked_transaction_id)

  // Party balances — receivable vs payable
  const partyBalanceMap = partyNetBalances(profilePartyTransactions)
  const totalReceivable = Array.from(partyBalanceMap.values()).filter(b => b > 0).reduce((s, b) => s + b, 0)

  const today = new Date()
  const in30Days = new Date(today)
  in30Days.setDate(in30Days.getDate() + 30)
  // Compare YYYY-MM-DD strings in local time (Date-parsing a bare date string
  // is UTC midnight, which dropped entries due today). Per-entry outstanding
  // after targeted + LIFO allocation — the same number the Parties page shows.
  const todayStr = todayLocalISO()
  const plus30Str = `${in30Days.getFullYear()}-${String(in30Days.getMonth() + 1).padStart(2, "0")}-${String(in30Days.getDate()).padStart(2, "0")}`
  const receivableIn30 = receivableDueInWindow(profilePartyTransactions, todayStr, plus30Str)

  // SIPs still due in the remainder of this month. sipStatusForMonth is the
  // one source of truth for paid/skipped (including SIP expenses logged by
  // hand); sipsDueRestOfMonth clamps the debit day to the month's length.
  const { unpaid: unpaidSips } = sipStatusForMonth(sips, sipPayments, currentMonthKey, transactions)
  const sipsDue = sipsDueRestOfMonth(unpaidSips, today)

  // Cash & Bank balances — derived from the same profile-wide transaction set
  const cashAndBank = cashAndBankAccounts(accounts)
  const accountBalances = cashAndBank.map((a) => ({
    account: a,
    balance: accountBalance(a, transactions),
  }))
  const totalAccountBalance = accountBalances.reduce((s, b) => s + b.balance, 0)

  // Cards are tracked as accounts (card dues shown separately below), so a
  // legacy "Credit Card Debt" liability is not a loan.
  const loanCount = liabilities.filter(l => l.liability_type !== "credit_card").length
  const legacyCardDues = liabilities
    .filter(l => l.liability_type === "credit_card")
    .reduce((s, l) => s + Number(l.outstanding_amount), 0)
  const cardDuesShown = wealth.cardDues + legacyCardDues

  // Asset allocation breakdown
  const allocationData = ASSET_CLASSES.map(cls => {
    const total = assets
      .filter(a => a.asset_class === cls.id)
      .reduce((sum, a) => sum + Number(a.current_value), 0)
    return { name: cls.label, value: total, id: cls.id, icon: cls.icon }
  }).filter(d => d.value > 0)

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Greeting skeleton */}
        <div>
          <div className="skeleton h-8 w-48 rounded-xl" />
          <div className="skeleton h-4 w-56 rounded-lg mt-2" />
        </div>
        {/* Summary cards skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="liquid-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="skeleton h-4 w-20 rounded-lg" />
                <div className="skeleton h-9 w-9 rounded-xl" />
              </div>
              <div className="skeleton h-8 w-32 rounded-lg" />
              <div className="skeleton h-3 w-28 rounded-lg" />
            </div>
          ))}
        </div>
        {/* Charts skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="liquid-glass rounded-2xl p-5">
            <div className="skeleton h-5 w-36 rounded-lg mb-4" />
            <div className="skeleton h-48 w-full rounded-xl" />
          </div>
          <div className="liquid-glass rounded-2xl p-5">
            <div className="skeleton h-5 w-36 rounded-lg mb-4" />
            <div className="skeleton h-48 w-full rounded-xl" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6" data-tour-page="dashboard">
      {/* Greeting - hidden on mobile since it's in the top bar */}
      <div className="hidden lg:block">
        <h1 className="text-[28px] font-semibold tracking-[-0.3px] text-ink">
          Hi, {user?.firstName || "there"}
        </h1>
        <p className="text-[14px] text-ink-44 mt-1">
          Here&apos;s your financial overview
        </p>
      </div>

      {/* Summary. DESIGN.md §1: net worth is the one honest number, so it
          takes hero rank rather than sitting in a row of three equal cards.
          Assets and liabilities are the evidence beneath it. */}
      <div className="liquid-glass overflow-hidden" data-tour-el="dashboard-summary">
        <div className="p-5 sm:p-6">
          <p className="label-mono">Net worth</p>
          <p className="font-mono tnum text-[40px] sm:text-[52px] leading-none tracking-tight text-ink mt-2">
            {formatCurrency(netWorth)}
          </p>
          {netWorthChange !== 0 && (
            <p
              className={`font-mono tnum text-[13px] mt-3 inline-flex items-center gap-1.5 ${
                netWorthChange >= 0 ? "val-gain" : "val-loss"
              }`}
            >
              {/* Never signal by colour alone: the arrow and sign carry it too. */}
              {netWorthChange >= 0 ? (
                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {netWorthChange >= 0 ? "+" : "−"}
              {Math.abs(netWorthChange).toFixed(1)}%
              <span className="text-ink-44">from last month</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-ink-12">
          <div className="p-5 border-b sm:border-b-0 sm:border-r border-ink-12">
            <div className="flex items-center gap-2">
              <Wallet className="w-3.5 h-3.5 text-ink-44" aria-hidden="true" />
              <p className="label-mono">Total assets</p>
            </div>
            <p className="font-mono tnum text-[22px] mt-1.5 text-ink">{formatCurrency(totalAssets)}</p>
            <p className="text-[12px] text-ink-44 mt-1">
              {formatCurrency(wealth.investments)} in {assets.length} investment{assets.length === 1 ? "" : "s"}
              {wealth.cashAndBank !== 0 && ` · ${formatCurrency(wealth.cashAndBank)} cash & bank`}
            </p>
          </div>

          <div className="p-5">
            <div className="flex items-center gap-2">
              <CreditCard className="w-3.5 h-3.5 text-ink-44" aria-hidden="true" />
              <p className="label-mono">Liabilities</p>
            </div>
            <p className="font-mono tnum text-[22px] mt-1.5 text-ink">{formatCurrency(totalLiabilities)}</p>
            <p className="text-[12px] text-ink-44 mt-1">
              {loanCount} active loan{loanCount === 1 ? "" : "s"}
              {cardDuesShown > 0 && ` · ${formatCurrency(cardDuesShown)} card dues`}
            </p>
          </div>
        </div>
      </div>

      {/* Cash & Bank balances */}
      {cashAndBank.length > 0 && (
        <Link href="/dashboard/accounts" className="block liquid-glass rounded-2xl p-5 transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <p className="text-[14px] text-ink-44 font-medium">Cash &amp; Bank</p>
            <div className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center">
              <Landmark className="w-5 h-5 text-ink" />
            </div>
          </div>
          <p className="text-[28px] font-semibold mt-2 text-ink">{formatCurrency(totalAccountBalance)}</p>
          <div className="mt-2 space-y-1">
            {[...accountBalances].sort((a, b) => b.balance - a.balance).slice(0, 3).map(({ account, balance }) => (
              <div key={account.id} className="flex items-center justify-between text-[12px]">
                <span className="flex items-center gap-1.5 text-ink-44 min-w-0">
                  {account.type === "cash"
                    ? <Banknote className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={1.5} />
                    : <Landmark className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={1.5} />}
                  <span className="truncate">{account.name}</span>
                </span>
                <span className="font-medium text-ink tabular-nums">{formatCurrency(balance)}</span>
              </div>
            ))}
            {cashAndBank.length > 3 && (
              <p className="text-[11px] text-ink-44">+{cashAndBank.length - 3} more</p>
            )}
          </div>
        </Link>
      )}

      {/* Credit card bills */}
      {cardSummary.cards.length > 0 && (
        <Link href="/dashboard/accounts" className="block liquid-glass rounded-2xl p-5 transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <p className="text-[14px] text-ink-44 font-medium">Credit Card Bills</p>
            <div className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center">
              <CreditCard className="w-5 h-5 text-ink" />
            </div>
          </div>
          <p className={`text-[28px] font-semibold mt-2 ${cardSummary.totalOutstanding > 0 ? "text-loss" : "text-ink"}`}>
            {cardSummary.totalOutstanding > 0 ? formatCurrency(cardSummary.totalOutstanding) : "No dues"}
          </p>
          {cardSummary.nextDue && cardSummary.nextDue.dueDate && (
            <p className={`text-[12px] mt-1 font-medium ${(cardSummary.nextDue.daysToDue ?? 99) <= 3 ? "text-loss" : "text-ink-44"}`}>
              {cardSummary.nextDue.account.name} due{" "}
              {new Date(`${cardSummary.nextDue.dueDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              {cardSummary.nextDue.daysToDue === 0 ? " · today" : cardSummary.nextDue.daysToDue ? ` · in ${cardSummary.nextDue.daysToDue}d` : ""}
            </p>
          )}
          <div className="mt-2 space-y-1">
            {cardSummary.cards.slice(0, 3).map(({ account, outstanding, available }) => (
              <div key={account.id} className="flex items-center justify-between text-[12px]">
                <span className="flex items-center gap-1.5 text-ink-44 min-w-0">
                  <CreditCard className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={1.5} />
                  <span className="truncate">{account.name}</span>
                  {available !== null && <span className="text-[11px] hidden sm:inline">· {formatCurrency(available)} left</span>}
                </span>
                <span className="font-medium text-ink tabular-nums">{outstanding > 0 ? formatCurrency(outstanding) : "Paid"}</span>
              </div>
            ))}
          </div>
        </Link>
      )}

      {/* Party Receivable Cards */}
      {(totalReceivable > 0 || receivableIn30 > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link href="/dashboard/parties" className="liquid-glass rounded-2xl p-5 transition hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="label-mono">Total receivable</p>
              <HandCoins className="w-4 h-4 text-ink-44" aria-hidden="true" />
            </div>
            <p className="font-mono tnum text-[26px] mt-2 text-ink">{formatCurrency(totalReceivable)}</p>
            <p className="text-[12px] text-ink-44 mt-1">
              {hasUnscopedPartyRows ? "from parties · includes entries across all profiles" : "from parties"}
            </p>
          </Link>

          <Link href="/dashboard/parties" className="liquid-glass rounded-2xl p-5 transition hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="label-mono">Receivable in 30 days</p>
              <Clock className="w-4 h-4 text-ink-44" aria-hidden="true" />
            </div>
            <p className="font-mono tnum text-[26px] mt-2 text-ink">{formatCurrency(receivableIn30)}</p>
            <p className="text-[12px] text-ink-44 mt-1">
              {hasUnscopedPartyRows ? "upcoming dues · across all profiles" : "upcoming dues"}
            </p>
          </Link>
        </div>
      )}

      {/* SIPs due this month */}
      {sipsDue.count > 0 && (
        <Link href="/dashboard/sips" className="block liquid-glass rounded-2xl p-5 transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <p className="text-[14px] text-ink-44 font-medium">SIPs due this month</p>
            <div className="w-9 h-9 rounded-xl bg-ink-06 flex items-center justify-center">
              <Repeat className="w-5 h-5 text-ink-64" />
            </div>
          </div>
          <p className="text-[28px] font-semibold mt-2 text-ink">{formatCurrency(sipsDue.amount)}</p>
          <p className="text-[12px] text-ink-44 mt-1">
            {sipsDue.count} SIP{sipsDue.count > 1 ? "s" : ""} remaining · next on day {sipsDue.nextDay}
          </p>
        </Link>
      )}

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Net Worth Trend */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[17px] font-semibold text-ink">Net Worth Trend</h3>
            <Link href="/dashboard/snapshots" className="text-[12px] text-ink-44 flex items-center gap-1 hover:text-ink transition-colors">
              View all <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          <NetWorthChart snapshots={orderedSnapshots} />
        </div>

        {/* Asset Allocation */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[17px] font-semibold text-ink">Asset Allocation</h3>
            <Link href="/dashboard/assets" className="text-[12px] text-ink-44 flex items-center gap-1 hover:text-ink transition-colors">
              Manage <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          <AllocationChart data={allocationData} />
        </div>
      </div>

      {/* Spending This Month */}
      <div className="liquid-glass rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[17px] font-semibold text-ink">Spending This Month</h3>
          <Link href="/dashboard/transactions" className="text-[12px] text-ink-44 flex items-center gap-1 hover:text-ink dark:hover:text-white transition-colors">
            All transactions <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
        <SpendingChart transactions={transactions} isLoading={loadingTransactions} />
      </div>

      {/* Goals Progress */}
      {goals.length > 0 && (
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[17px] font-semibold text-ink">Goals Progress</h3>
            <Link href="/dashboard/goals" className="text-[12px] text-ink-44 flex items-center gap-1 hover:text-ink transition-colors">
              View all <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {goals.slice(0, 3).map((goal) => {
              const progress = goalProgressPct(goal, assets)
              return (
                <div key={goal.id} className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center">
                    <Target className="w-5 h-5 text-ink" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-ink truncate">{goal.name}</p>
                      <p className="text-[12px] text-ink-44">{progress.toFixed(0)}%</p>
                    </div>
                    <div className="mt-1.5 h-2 bg-surface-sunken rounded-full overflow-hidden">
                      <div
                        className="h-full bg-ink rounded-full transition duration-300"
                        style={{ width: `${Math.min(progress, 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { href: "/dashboard/assets?action=add", label: "Add Asset", Icon: Plus },
          { href: "/dashboard/transactions?action=add", label: "Log Expense", Icon: Receipt },
          { href: "/dashboard/snapshots?action=take", label: "Take Snapshot", Icon: Camera },
          { href: "/dashboard/assets?action=import", label: "Import Data", Icon: Download },
        ].map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="liquid-glass rounded-2xl p-4 transition duration-300 text-center flex flex-col items-center"
          >
            <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center">
              <action.Icon className="w-5 h-5 text-ink" strokeWidth={1.5} />
            </div>
            <p className="text-[12px] font-medium text-ink-44 mt-2">{action.label}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
