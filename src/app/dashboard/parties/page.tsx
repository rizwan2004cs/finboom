"use client"

import { Suspense } from "react"
import { useEffect, useMemo, useRef, useState } from "react"
import { useUser } from "@/hooks/use-auth"
import { deleteRow, fetchTable } from "@/lib/offline"
import { useOfflineQuery } from "@/hooks/use-offline-query"
import { useQueryClient } from "@tanstack/react-query"
import { useSearchParams } from "next/navigation"
import {
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpLeft,
  Trash2,
  Pencil,
  Clock,
  AlertCircle,
  CheckCircle2,
  User,
  HandCoins,
  ChevronLeft,
} from "lucide-react"
import type { Party, PartyTransaction, Transaction } from "@/lib/types"
import { AddPartyTransactionModal } from "@/components/modals/add-party-transaction-modal"
import { AddPartyModal } from "@/components/modals/add-party-modal"
import { EditPartyModal } from "@/components/modals/edit-party-modal"
import { useCurrency } from "@/hooks/use-currency"
import { formatDueDate, todayLocalISO } from "@/lib/utils"
import { deleteTransactionWithLinks } from "@/lib/finance/delete-transaction"
import {
  entriesDueInWindow,
  entryOutstanding,
  isEntryOpen,
  outstandingByEntry,
  overdueEntries,
  partyNetBalances,
  receivableDueInWindow,
} from "@/lib/finance/parties"

const typeConfig = {
  lent: { label: "Gave", icon: ArrowUpRight, color: "text-loss", bg: "bg-loss-wash" },
  received_back: { label: "Received Back", icon: ArrowDownLeft, color: "text-gain", bg: "bg-gain-wash" },
  borrowed: { label: "Borrowed", icon: ArrowDownRight, color: "text-accent", bg: "bg-accent-wash" },
  paid_back: { label: "Paid Back", icon: ArrowUpLeft, color: "text-ink-64", bg: "bg-ink-06" },
}

// Filter options for the Transactions tab (by entry type) and the Parties tab
// (by net balance status). "Receivable" = parties who owe you, "Payable" =
// parties you owe, "Settled" = net zero.
type TxFilter = "all" | keyof typeof typeConfig
type PartyBalanceFilter = "all" | "receivable" | "payable" | "settled"

const TX_FILTERS: { id: TxFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "lent", label: "Gave" },
  { id: "received_back", label: "Received Back" },
  { id: "borrowed", label: "Borrowed" },
  { id: "paid_back", label: "Paid Back" },
]

const PARTY_FILTERS: { id: PartyBalanceFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "receivable", label: "Receivable" },
  { id: "payable", label: "Payable" },
  { id: "settled", label: "Settled" },
]

function PartiesPageInner() {
  const { formatCompact: formatCurrency } = useCurrency()
  const { user } = useUser()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<"transactions" | "parties">("transactions")
  const [showAddTransaction, setShowAddTransaction] = useState(false)
  const [showAddParty, setShowAddParty] = useState(false)
  const [settlePartyId, setSettlePartyId] = useState<string | null>(null)
  const [settleType, setSettleType] = useState<"received_back" | "paid_back">("received_back")
  // Entry-level settle target: id of the lent/borrowed entry plus its
  // outstanding remainder (prefills the modal amount).
  const [settleTarget, setSettleTarget] = useState<{ id: string; amount: number } | null>(null)
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null)
  const [editingParty, setEditingParty] = useState<Party | null>(null)
  const [deletingPartyId, setDeletingPartyId] = useState<string | null>(null)
  const [txFilter, setTxFilter] = useState<TxFilter>("all")
  const [partyFilter, setPartyFilter] = useState<PartyBalanceFilter>("all")

  const { data: parties = [], isLoading: loadingParties } = useOfflineQuery<Party>(
    "parties", user?.id, { order: { column: "name", ascending: true } }
  )
  const { data: rawTx = [], isLoading: loadingTx } = useOfflineQuery<PartyTransaction>(
    "party_transactions", user?.id, { order: { column: "date", ascending: false } }
  )
  const loading = loadingParties || loadingTx

  const transactions = useMemo(() => {
    const partyMap = new Map(parties.map(p => [p.id, p]))
    return rawTx
      .map(tx => ({ ...tx, party: partyMap.get(tx.party_id) as Party }))
      .filter(tx => tx.party)
  }, [parties, rawTx])

  const filteredTransactions = useMemo(
    () => (txFilter === "all" ? transactions : transactions.filter(tx => tx.type === txFilter)),
    [transactions, txFilter],
  )

  const invalidateParties = () => {
    queryClient.invalidateQueries({ queryKey: ["parties"] })
    queryClient.invalidateQueries({ queryKey: ["party_transactions"] })
  }

  useEffect(() => {
    if (searchParams.get("action") === "add") setShowAddTransaction(true)
  }, [searchParams])

  // In-flight guard: a double-click re-enters before the cache invalidates
  // and would run the cascade twice while the first delete is still settling.
  const deleteInFlightRef = useRef(false)

  // Remove the income/expense row a party entry created, together with
  // whatever hangs off it, through the shared helper so this page, the
  // Transactions page and the assistant cascade identically (and offline).
  // The helper also removes every party row linked to that transaction —
  // the entry itself included — so the ids it took care of are returned and
  // the caller skips them. Returns null when the delete failed.
  async function deleteLinkedTransaction(ptx: PartyTransaction): Promise<Set<string> | null> {
    const linkedId = ptx.linked_transaction_id
    if (!linkedId || !user) return new Set()
    // fetchTable's failure fallback hands back the unfiltered cache, so the
    // match is re-verified locally.
    const linked = (await fetchTable<Transaction>("transactions", user.id, {
      filters: [{ column: "id", op: "eq", value: linkedId }],
    })).find(t => t.id === linkedId)
    // Already gone (deleted from the Transactions page) — nothing to cascade.
    if (!linked) return new Set()
    const result = await deleteTransactionWithLinks(user.id, linked, { partyTransactions: rawTx })
    if (result.error) return null
    return new Set(result.deletedPartyTransactions.map(p => p.id))
  }

  function invalidateAfterCascade() {
    invalidateParties()
    queryClient.invalidateQueries({ queryKey: ["transactions"] })
    queryClient.invalidateQueries({ queryKey: ["sip_payments"] })
  }

  async function handleDelete(id: string) {
    if (deleteInFlightRef.current) return
    deleteInFlightRef.current = true
    try {
      const ptx = transactions.find(tx => tx.id === id)
      const handled = ptx ? await deleteLinkedTransaction(ptx) : new Set<string>()
      if (!handled) {
        window.dispatchEvent(
          new CustomEvent("finboom:write-error", {
            detail: "Couldn't delete the linked transaction: nothing was deleted. Try again.",
          }),
        )
        return
      }
      if (!handled.has(id)) await deleteRow("party_transactions", id)
      invalidateAfterCascade()
    } finally {
      deleteInFlightRef.current = false
    }
  }

  async function handleDeleteParty(id: string) {
    if (deleteInFlightRef.current) return
    deleteInFlightRef.current = true
    try {
      const partyTxs = transactions.filter(tx => tx.party_id === id)
      const handled = new Set<string>()
      for (const ptx of partyTxs) {
        if (handled.has(ptx.id)) continue
        const done = await deleteLinkedTransaction(ptx)
        if (!done) {
          window.dispatchEvent(
            new CustomEvent("finboom:write-error", {
              detail: "Couldn't delete linked transactions: party not deleted. Try again.",
            }),
          )
          setDeletingPartyId(null)
          return
        }
        for (const pid of done) handled.add(pid)
      }
      // Remove the remaining entries explicitly rather than relying on the
      // server's ON DELETE CASCADE — that cascade never reaches IndexedDB
      // (delta sync can't see deletes), so offline the rows would linger and
      // keep counting in receivables. Queued deletes are idempotent against it.
      for (const ptx of partyTxs) {
        if (!handled.has(ptx.id)) await deleteRow("party_transactions", ptx.id)
      }
      await deleteRow("parties", id)
      setDeletingPartyId(null)
      setSelectedPartyId(null)
      invalidateAfterCascade()
    } finally {
      deleteInFlightRef.current = false
    }
  }

  // Net balance per party (shared allocator — same numbers as the dashboard
  // and the assistant). Every party appears, even with no entries.
  const partyBalances = useMemo(() => {
    const net = partyNetBalances(transactions)
    const txCount = new Map<string, number>()
    for (const tx of transactions) txCount.set(tx.party_id, (txCount.get(tx.party_id) ?? 0) + 1)
    return parties
      .map(party => ({ party, balance: net.get(party.id) ?? 0, txCount: txCount.get(party.id) ?? 0 }))
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
  }, [parties, transactions])

  const filteredPartyBalances = useMemo(() => {
    if (partyFilter === "receivable") return partyBalances.filter(p => p.balance > 0)
    if (partyFilter === "payable") return partyBalances.filter(p => p.balance < 0)
    if (partyFilter === "settled") return partyBalances.filter(p => p.balance === 0)
    return partyBalances
  }, [partyBalances, partyFilter])

  const totalReceivable = partyBalances
    .filter(p => p.balance > 0)
    .reduce((sum, p) => sum + p.balance, 0)
  const totalPayable = partyBalances
    .filter(p => p.balance < 0)
    .reduce((sum, p) => sum + Math.abs(p.balance), 0)

  // Remaining outstanding per individual obligation (targeted
  // settles_transaction_id first, then LIFO) — see lib/finance/parties.ts.
  const outstandingByTx = useMemo(() => outstandingByEntry(transactions), [transactions])

  // An obligation is unsettled while it still has an outstanding remainder.
  const isUnsettled = (tx: PartyTransaction) => isEntryOpen(tx, outstandingByTx)

  // Still-open lent/borrowed entries, newest first — the settle modal offers
  // these so a repayment can be pinned to a specific entry.
  const openObligations = useMemo(
    () =>
      transactions
        .filter(t => isEntryOpen(t, outstandingByTx))
        .map(t => ({
          id: t.id,
          party_id: t.party_id,
          type: t.type as "lent" | "borrowed",
          date: t.date,
          amount: Number(t.amount),
          outstanding: entryOutstanding(t, outstandingByTx),
        }))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, outstandingByTx]
  )

  // Receivable within 30 days — Σ remaining outstanding of `lent` entries with
  // a due date in the window, the same figure the dashboard "Receivable in
  // 30 Days" tile shows. Borrowed entries are excluded on purpose: mixing
  // money owed to you with money you owe made one number mean two things.
  // Compare YYYY-MM-DD strings in local time. `new Date("YYYY-MM-DD")` parses
  // as UTC midnight, which made entries due *today* read as overdue from
  // 05:30 IST and simultaneously drop out of the due-soon window.
  const todayStr = todayLocalISO()
  const in30Days = new Date()
  in30Days.setDate(in30Days.getDate() + 30)
  const plus30Str = `${in30Days.getFullYear()}-${String(in30Days.getMonth() + 1).padStart(2, "0")}-${String(in30Days.getDate()).padStart(2, "0")}`
  const dueSoon = entriesDueInWindow(transactions, todayStr, plus30Str, outstandingByTx)
    .filter(tx => tx.type === "lent")
  const dueSoonAmount = receivableDueInWindow(transactions, todayStr, plus30Str)

  // Overdue items — still-outstanding receivables and payables past their due date.
  const overdue = overdueEntries(transactions, todayStr, outstandingByTx)

  function handleSettle(
    partyId: string,
    balance: number,
    target?: { id: string; amount: number }
  ) {
    setSettlePartyId(partyId)
    setSettleType(balance > 0 ? "received_back" : "paid_back")
    setSettleTarget(target ?? null)
    setShowAddTransaction(true)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div><div className="skeleton h-7 w-32 rounded-xl" /><div className="skeleton h-4 w-48 rounded-lg mt-1" /></div>
          <div className="skeleton h-10 w-10 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="liquid-glass rounded-2xl p-5 space-y-3">
              <div className="skeleton h-4 w-20 rounded-lg" />
              <div className="skeleton h-8 w-32 rounded-lg" />
            </div>
          ))}
        </div>
        {[1, 2, 3].map(i => (
          <div key={i} className="liquid-glass rounded-2xl p-4">
            <div className="skeleton h-5 w-full rounded-lg" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6" data-tour-page="parties">
      {/* Header */}
      <div className="flex items-center justify-between" data-tour-el="parties-header">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.3px] text-ink">Parties</h1>
          <p className="text-[14px] text-ink-44 mt-0.5">Track money given & received</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAddParty(true)}
            className="p-2.5 rounded-xl bg-surface/[0.06] border border-white/40 dark:border-white/[0.08] hover:bg-surface dark:hover:bg-white/[0.1] transition"
            title="Add party"
          >
            <User className="w-5 h-5 text-ink" />
          </button>
          <button
            onClick={() => { setSettlePartyId(null); setShowAddTransaction(true) }}
            className="p-2.5 rounded-xl bg-ink text-primary-foreground hover:opacity-90 transition"
            title="Add transaction"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-[14px] text-ink-44 font-medium">To Receive</p>
            <div className="w-9 h-9 rounded-xl bg-gain-wash flex items-center justify-center">
              <ArrowDownLeft className="w-5 h-5 text-gain" />
            </div>
          </div>
          <p className="text-[28px] font-semibold mt-2 text-gain">{formatCurrency(totalReceivable)}</p>
          <p className="text-[12px] text-ink-44 mt-1">
            {partyBalances.filter(p => p.balance > 0).length} parties owe you
          </p>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-[14px] text-ink-44 font-medium">To Pay</p>
            <div className="w-9 h-9 rounded-xl bg-loss-wash flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5 text-loss" />
            </div>
          </div>
          <p className="text-[28px] font-semibold mt-2 text-loss">{formatCurrency(totalPayable)}</p>
          <p className="text-[12px] text-ink-44 mt-1">
            {partyBalances.filter(p => p.balance < 0).length} parties you owe
          </p>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-[14px] text-ink-44 font-medium">Receivable in 30 Days</p>
            <div className="w-9 h-9 rounded-xl bg-accent-wash flex items-center justify-center">
              <Clock className="w-5 h-5 text-accent" />
            </div>
          </div>
          <p className="text-[28px] font-semibold mt-2 text-accent">{formatCurrency(dueSoonAmount)}</p>
          <p className="text-[12px] text-ink-44 mt-1">{dueSoon.length} {dueSoon.length === 1 ? "entry" : "entries"} due to you</p>
        </div>
      </div>

      {/* Overdue alerts */}
      {overdue.length > 0 && (
        <div className="liquid-glass rounded-2xl p-4 border border-loss/80 bg-loss-wash/40">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-loss-wash flex items-center justify-center">
              <AlertCircle className="w-4 h-4 text-loss" />
            </div>
            <div>
              <p className="text-sm font-semibold text-loss">Overdue</p>
              <p className="text-[11px] text-loss/80">{overdue.length} {overdue.length === 1 ? "entry" : "entries"} past due date</p>
            </div>
          </div>
          <div className="space-y-2">
            {overdue.map(tx => {
              // "T00:00:00" forces local-time parsing; a bare date string is UTC.
              const due = new Date(`${tx.due_date!}T00:00:00`)
              due.setHours(0, 0, 0, 0)
              const now = new Date()
              now.setHours(0, 0, 0, 0)
              const daysLate = Math.floor((now.getTime() - due.getTime()) / 86400000)
              const isReceivable = tx.type === "lent"
              return (
                <div
                  key={tx.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-surface/[0.04] border border-loss"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-ink truncate">
                        {tx.party?.name ?? "Unknown"}
                      </p>
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-loss-wash text-loss">
                        {daysLate}d late
                      </span>
                    </div>
                    <p className="text-[12px] text-ink-44 mt-0.5">
                      {isReceivable ? "They owe you" : "You owe"} · due {formatDueDate(tx.due_date!)}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-loss tabular-nums">
                    {formatCurrency(entryOutstanding(tx, outstandingByTx))}
                  </p>
                  {/* Direction comes from the entry being settled, not the
                      party's net balance: with mixed lent+borrowed entries
                      the net sign can point the repayment the wrong way. */}
                  <button
                    type="button"
                    onClick={() =>
                      handleSettle(tx.party_id, tx.type === "lent" ? 1 : -1, {
                        id: tx.id,
                        amount: entryOutstanding(tx, outstandingByTx),
                      })
                    }
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium bg-ink text-primary-foreground hover:opacity-90 transition-opacity"
                  >
                    Settle
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Tab switcher */}
      <div className="flex bg-surface-sunken rounded-xl p-1">
        <button
          onClick={() => setTab("transactions")}
          className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition ${
            tab === "transactions" ? "bg-surface text-ink shadow-sm" : "text-ink-44"
          }`}
        >
          Transactions
        </button>
        <button
          onClick={() => setTab("parties")}
          className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition ${
            tab === "parties" ? "bg-surface text-ink shadow-sm" : "text-ink-44"
          }`}
        >
          Parties ({parties.length})
        </button>
      </div>

      {/* Transactions tab */}
      {tab === "transactions" && (
        <div className="space-y-3">
          {transactions.length === 0 ? (
            <div className="liquid-glass rounded-2xl p-8 text-center">
              <HandCoins className="w-10 h-10 text-ink-44 mx-auto" />
              <p className="text-[15px] font-medium text-ink mt-3">No party transactions yet</p>
              <p className="text-[13px] text-ink-44 mt-1">Start tracking money given & received</p>
              <button
                onClick={() => setShowAddTransaction(true)}
                className="mt-4 px-5 py-2.5 rounded-xl bg-ink text-primary-foreground text-sm font-medium hover:opacity-90 transition"
              >
                Add First Entry
              </button>
            </div>
          ) : (
            <>
              {/* Type filter chips */}
              <div className="flex flex-wrap gap-2">
                {TX_FILTERS.map(f => (
                  <button
                    key={f.id}
                    onClick={() => setTxFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                      txFilter === f.id
                        ? "bg-ink text-primary-foreground"
                        : "bg-surface/[0.06] text-ink-44 hover:bg-surface dark:hover:bg-white/[0.1]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredTransactions.length === 0 ? (
                <div className="liquid-glass rounded-2xl p-6 text-center">
                  <p className="text-[13px] text-ink-44">No entries match this filter.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredTransactions.map(tx => {
                    const config = typeConfig[tx.type]
                    const Icon = config.icon
                    const isOverdue = tx.due_date && tx.due_date < todayStr && isUnsettled(tx)
                    return (
                      <div key={tx.id} className="liquid-glass rounded-2xl p-4 flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl ${config.bg} flex items-center justify-center flex-shrink-0`}>
                          <Icon className={`w-5 h-5 ${config.color}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-[14px] font-medium text-ink truncate max-w-[120px] sm:max-w-none">{tx.party?.name}</p>
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-md flex-shrink-0 ${config.bg} ${config.color}`}>
                              {config.label}
                            </span>
                            {isOverdue && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-loss-wash text-loss flex-shrink-0">
                                Overdue
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 overflow-hidden">
                            <p className="text-[12px] text-ink-44 flex-shrink-0">
                              {new Date(tx.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                            </p>
                            {tx.due_date && (
                              <p className="text-[12px] text-ink-44 flex-shrink-0">
                                · Due {formatDueDate(tx.due_date)}
                              </p>
                            )}
                            {tx.notes && (
                              <p className="text-[12px] text-ink-44 truncate">· {tx.notes}</p>
                            )}
                          </div>
                        </div>
                        <p className={`text-[15px] font-semibold tabular-nums whitespace-nowrap flex-shrink-0 ${
                          tx.type === "lent" || tx.type === "paid_back" ? "text-loss" : "text-gain"
                        }`}>
                          {tx.type === "lent" || tx.type === "paid_back" ? "-" : "+"}₹{Number(tx.amount).toLocaleString("en-IN")}
                        </p>
                        <button aria-label="Delete"
                          onClick={() => handleDelete(tx.id)}
                          className="p-2 rounded-lg hover:bg-surface-sunken dark:hover:bg-white/[0.08] transition flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4 text-ink-44" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Parties tab */}
      {tab === "parties" && (
        <div className="space-y-3">
          {partyBalances.length === 0 ? (
            <div className="liquid-glass rounded-2xl p-8 text-center">
              <User className="w-10 h-10 text-ink-44 mx-auto" />
              <p className="text-[15px] font-medium text-ink mt-3">No parties yet</p>
              <p className="text-[13px] text-ink-44 mt-1">Add people you exchange money with</p>
              <button
                onClick={() => setShowAddParty(true)}
                className="mt-4 px-5 py-2.5 rounded-xl bg-ink text-primary-foreground text-sm font-medium hover:opacity-90 transition"
              >
                Add Party
              </button>
            </div>
          ) : selectedPartyId ? (() => {
            const entry = partyBalances.find(p => p.party.id === selectedPartyId)
            if (!entry) return null
            const { party, balance } = entry
            const partyTxs = transactions.filter(tx => tx.party_id === selectedPartyId)
            const totalGave = partyTxs.filter(tx => tx.type === "lent").reduce((s, tx) => s + Number(tx.amount), 0)
            const totalReceivedBack = partyTxs.filter(tx => tx.type === "received_back").reduce((s, tx) => s + Number(tx.amount), 0)
            const totalBorrowed = partyTxs.filter(tx => tx.type === "borrowed").reduce((s, tx) => s + Number(tx.amount), 0)
            const totalPaidBack = partyTxs.filter(tx => tx.type === "paid_back").reduce((s, tx) => s + Number(tx.amount), 0)

            return (
              <div className="space-y-3">
                {/* Party header */}
                <div className="liquid-glass rounded-2xl p-4">
                  <div className="flex items-center gap-3">
                    <button aria-label="Back"
                      onClick={() => setSelectedPartyId(null)}
                      className="p-1.5 rounded-lg hover:bg-surface-sunken dark:hover:bg-white/[0.08] transition"
                    >
                      <ChevronLeft className="w-5 h-5 text-ink" />
                    </button>
                    <div className="w-10 h-10 rounded-xl bg-surface-sunken flex items-center justify-center flex-shrink-0">
                      <span className="text-[15px] font-semibold text-ink">
                        {party.name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[16px] font-semibold text-ink">{party.name}</p>
                      {party.phone && <p className="text-[12px] text-ink-44">{party.phone}</p>}
                      {party.notes && <p className="text-[12px] text-ink-44">{party.notes}</p>}
                    </div>
                    <div className="flex items-center gap-1 mr-2">
                      <button
                        onClick={() => setEditingParty(party)}
                        className="p-2 rounded-lg hover:bg-surface-sunken dark:hover:bg-white/[0.08] transition"
                        title="Edit party"
                      >
                        <Pencil className="w-4 h-4 text-ink-44" />
                      </button>
                      <button
                        onClick={() => setDeletingPartyId(party.id)}
                        className="p-2 rounded-lg hover:bg-loss-wash dark:hover:bg-loss/10 transition"
                        title="Delete party"
                      >
                        <Trash2 className="w-4 h-4 text-ink-44 hover:text-loss" />
                      </button>
                    </div>
                    <div className="text-right">
                      {balance === 0 ? (
                        <div className="flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4 text-gain" />
                          <span className="text-[13px] font-medium text-gain">Settled</span>
                        </div>
                      ) : (
                        <>
                          <p className={`text-[18px] font-bold tabular-nums ${balance > 0 ? "text-gain" : "text-loss"}`}>
                            {balance > 0 ? "+" : "-"}₹{Math.abs(balance).toLocaleString("en-IN")}
                          </p>
                          <p className="text-[11px] text-ink-44">
                            {balance > 0 ? "will receive" : "you owe"}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Summary breakdown */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="liquid-glass rounded-xl p-3">
                    <p className="text-[11px] text-ink-44 font-medium">Gave</p>
                    <p className="text-[16px] font-semibold text-loss tabular-nums">{formatCurrency(totalGave)}</p>
                  </div>
                  <div className="liquid-glass rounded-xl p-3">
                    <p className="text-[11px] text-ink-44 font-medium">Received Back</p>
                    <p className="text-[16px] font-semibold text-gain tabular-nums">{formatCurrency(totalReceivedBack)}</p>
                  </div>
                  <div className="liquid-glass rounded-xl p-3">
                    <p className="text-[11px] text-ink-44 font-medium">Borrowed</p>
                    <p className="text-[16px] font-semibold text-accent tabular-nums">{formatCurrency(totalBorrowed)}</p>
                  </div>
                  <div className="liquid-glass rounded-xl p-3">
                    <p className="text-[11px] text-ink-44 font-medium">Paid Back</p>
                    <p className="text-[16px] font-semibold text-ink-64 tabular-nums">{formatCurrency(totalPaidBack)}</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  {balance !== 0 && (
                    <button
                      onClick={() => handleSettle(party.id, balance)}
                      className="flex-1 py-2.5 rounded-xl bg-surface-sunken text-[13px] font-medium text-ink hover:bg-ink-06 transition"
                    >
                      {balance > 0 ? "Record Payment Received" : "Record Payment Made"}
                    </button>
                  )}
                  <button
                    onClick={() => { setSettlePartyId(party.id); setShowAddTransaction(true) }}
                    className="flex-1 py-2.5 rounded-xl bg-ink text-primary-foreground text-[13px] font-medium hover:opacity-90 transition"
                  >
                    Add Transaction
                  </button>
                </div>

                {/* Transaction list */}
                <p className="text-[13px] font-medium text-ink-44 pt-1">All Transactions ({partyTxs.length})</p>
                {partyTxs.length === 0 ? (
                  <div className="liquid-glass rounded-2xl p-6 text-center">
                    <p className="text-[13px] text-ink-44">No transactions with {party.name} yet</p>
                  </div>
                ) : (
                  partyTxs.map(tx => {
                    const config = typeConfig[tx.type]
                    const Icon = config.icon
                    const isOverdue = tx.due_date && tx.due_date < todayStr && isUnsettled(tx)
                    return (
                      <div key={tx.id} className="liquid-glass rounded-2xl p-4 flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl ${config.bg} flex items-center justify-center flex-shrink-0`}>
                          <Icon className={`w-4 h-4 ${config.color}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md flex-shrink-0 ${config.bg} ${config.color}`}>
                              {config.label}
                            </span>
                            {isOverdue && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-loss-wash text-loss flex-shrink-0">
                                Overdue
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 overflow-hidden">
                            <p className="text-[12px] text-ink-44 flex-shrink-0">
                              {new Date(tx.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                            </p>
                            {tx.due_date && (
                              <p className="text-[12px] text-ink-44 flex-shrink-0">
                                · Due {formatDueDate(tx.due_date)}
                              </p>
                            )}
                            {tx.notes && (
                              <p className="text-[12px] text-ink-44 truncate">· {tx.notes}</p>
                            )}
                          </div>
                        </div>
                        <p className={`text-[15px] font-semibold tabular-nums whitespace-nowrap flex-shrink-0 ${
                          tx.type === "lent" || tx.type === "paid_back" ? "text-loss" : "text-gain"
                        }`}>
                          {tx.type === "lent" || tx.type === "paid_back" ? "-" : "+"}₹{Number(tx.amount).toLocaleString("en-IN")}
                        </p>
                        <button aria-label="Delete"
                          onClick={() => handleDelete(tx.id)}
                          className="p-2 rounded-lg hover:bg-surface-sunken dark:hover:bg-white/[0.08] transition flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4 text-ink-44" />
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            )
          })() : (
            <>
              {/* Status filter chips */}
              <div className="flex flex-wrap gap-2">
                {PARTY_FILTERS.map(f => (
                  <button
                    key={f.id}
                    onClick={() => setPartyFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                      partyFilter === f.id
                        ? "bg-ink text-primary-foreground"
                        : "bg-surface/[0.06] text-ink-44 hover:bg-surface dark:hover:bg-white/[0.1]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredPartyBalances.length === 0 ? (
                <div className="liquid-glass rounded-2xl p-6 text-center">
                  <p className="text-[13px] text-ink-44">No parties match this filter.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredPartyBalances.map(({ party, balance, txCount }) => (
                    <div
                      key={party.id}
                      className="liquid-glass rounded-2xl p-4 flex items-center gap-3 cursor-pointer hover:shadow-md transition"
                      onClick={() => setSelectedPartyId(party.id)}
                    >
                      <div className="w-10 h-10 rounded-xl bg-surface-sunken flex items-center justify-center flex-shrink-0">
                        <span className="text-[15px] font-semibold text-ink">
                          {party.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-medium text-ink truncate">{party.name}</p>
                        <p className="text-[12px] text-ink-44">{txCount} transactions</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        {balance === 0 ? (
                          <div className="flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4 text-gain" />
                            <span className="text-[13px] font-medium text-gain">Settled</span>
                          </div>
                        ) : (
                          <>
                            <p className={`text-[16px] font-semibold tabular-nums ${balance > 0 ? "text-gain" : "text-loss"}`}>
                              {balance > 0 ? "+" : "-"}₹{Math.abs(balance).toLocaleString("en-IN")}
                            </p>
                            <p className="text-[11px] text-ink-44">
                              {balance > 0 ? "will receive" : "you owe"}
                            </p>
                          </>
                        )}
                      </div>
                      {balance !== 0 && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleSettle(party.id, balance) }}
                          className="px-3 py-1.5 rounded-lg bg-surface-sunken text-[12px] font-medium text-ink hover:bg-ink-06 transition flex-shrink-0"
                        >
                          Settle
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Modals */}
      {showAddTransaction && (
        <AddPartyTransactionModal
          onClose={() => { setShowAddTransaction(false); setSettlePartyId(null); setSettleTarget(null) }}
          onSave={() => { setShowAddTransaction(false); setSettlePartyId(null); setSettleTarget(null); invalidateParties() }}
          preselectedPartyId={settlePartyId || undefined}
          preselectedType={settlePartyId ? settleType : undefined}
          settlesTransactionId={settleTarget?.id}
          prefillAmount={settleTarget ? String(settleTarget.amount) : undefined}
          openObligations={openObligations}
        />
      )}
      {showAddParty && (
        <AddPartyModal
          onClose={() => setShowAddParty(false)}
          onSave={() => { setShowAddParty(false); invalidateParties() }}
        />
      )}
      {editingParty && (
        <EditPartyModal
          party={editingParty}
          onClose={() => setEditingParty(null)}
          onSave={() => { setEditingParty(null); invalidateParties() }}
        />
      )}
      {deletingPartyId && (
        <div className="fixed inset-0 z-60 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeletingPartyId(null)} />
          <div className="relative w-full sm:max-w-sm bg-surface rounded-2xl border border-white/40 dark:border-white/[0.08] shadow-xl p-6 text-center">
            <p className="text-[16px] font-semibold text-ink">Delete Party?</p>
            <p className="text-[13px] text-ink-44 mt-2">This will also delete all transactions with this party. This cannot be undone.</p>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setDeletingPartyId(null)}
                className="flex-1 py-2.5 rounded-xl bg-surface-sunken text-[13px] font-medium text-ink hover:bg-ink-06 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteParty(deletingPartyId)}
                className="flex-1 py-2.5 rounded-xl bg-loss text-white text-[13px] font-medium hover:bg-loss transition"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function PartiesPage() {
  return (
    <Suspense fallback={
      <div className="space-y-6">
        <div className="skeleton h-7 w-32 rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="liquid-glass rounded-2xl p-5"><div className="skeleton h-8 w-32 rounded-lg" /></div>
          ))}
        </div>
      </div>
    }>
      <PartiesPageInner />
    </Suspense>
  )
}
