"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { createFailureBreaker } from "@/lib/assistant/breaker"
import { useUser } from "@/hooks/use-auth"
import { useProfile } from "@/hooks/use-profile"
import { fetchTable, insertRow, updateRow, deleteRow, getAll } from "@/lib/offline"
import {
  accountBalance,
  cashAndBankAccounts,
  isAccountMovement,
  summarizeCards,
} from "@/lib/finance/accounts"
import { sumCashflow, transactionsInMonth, sipStatusForMonth } from "@/lib/finance/monthly-cashflow"
import { transactionDateError, spendGuardFor, isValidCategoryFor } from "@/lib/finance/transaction-guard"
import { deleteTransactionWithLinks } from "@/lib/finance/delete-transaction"
import { partyNetBalances } from "@/lib/finance/parties"
import { getPreferredAccountId } from "@/lib/accounts/default-account"
import { ADJUSTMENT_CATEGORY, TRANSFER_CATEGORY } from "@/lib/constants"
import { todayLocalISO } from "@/lib/utils"
import type {
  Account,
  Asset,
  Budget,
  Party,
  PartyTransaction,
  Sip,
  SipPayment,
  Transaction,
} from "@/lib/types"
import type {
  AssistantAction,
  AssistantContext,
  AssistantMessage,
  AssistantResponse,
} from "@/lib/assistant/actions"
import { Sparkles, X, Send, Loader2, Check, Undo2, Plus, History, Trash2, CornerDownLeft, Mic, Square, Volume2, VolumeX } from "lucide-react"
import { isVoiceInputSupported, isVoiceOutputSupported, listen, speak, stopSpeaking, type VoiceSession } from "@/lib/voice/speech"
import { EXPENSE_CATEGORIES as VOICE_EXPENSE_CATS, INCOME_CATEGORIES as VOICE_INCOME_CATS } from "@/lib/constants"
import { TurnMinimap } from "@/components/assistant/turn-minimap"

// In-app AI assistant: type "I spent 10 rs for tea" → the model extracts the
// fields (asking only for what's missing), proposes one action, and after an
// explicit Confirm the CLIENT executes it through the same offline-first
// mutations the manual modals use. Every receipt has Undo.

type UndoPlan =
  | { type: "delete"; rows: Array<{ table: string; id: string }> }
  | { type: "revert"; targets: Array<{ table: string; id: string; prev: Record<string, unknown> }> }
  | { type: "restore"; rows: Array<{ table: string; row: Record<string, unknown> }> }
  | { type: "sip_unmark"; paymentId: string }

type ChatMessage = AssistantMessage & {
  id: string
  receipt?: string
  undo?: UndoPlan
  undone?: boolean
  // "[DATA] …" query results: sent to the model, never rendered.
  hidden?: boolean
  // Quick-reply chips for multiple-choice questions.
  options?: string[]
}

type ChatSession = { id: string; title: string; createdAt: string; messages: ChatMessage[] }

type PendingAction = AssistantAction & { summary: string }

const HISTORY_LIMIT = 40
const SESSION_LIMIT = 15

// sip_payments is owned by /api/sip-payments; offline (or when the call
// fails) fall back to the IndexedDB copy the hook keeps warm, so paid/skipped
// SIPs are not all presented as due.
async function loadSipPayments(): Promise<SipPayment[]> {
  try {
    const res = await fetch("/api/sip-payments")
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return (data.payments ?? []) as SipPayment[]
  } catch {
    return getAll<SipPayment>("sip_payments").catch(() => [] as SipPayment[])
  }
}

// Parties are household-level (no profile_id); an entry belongs to a profile
// through the transaction it created. Legacy rows without a link are kept —
// they show under every profile rather than vanishing.
function scopePartyTxToProfile<T extends Pick<PartyTransaction, "linked_transaction_id">>(
  partyTx: T[],
  profileTxIds: Set<string>
): T[] {
  return partyTx.filter((t) => !t.linked_transaction_id || profileTxIds.has(t.linked_transaction_id))
}

// How a transaction is tied to something else — the model must not edit
// transfer legs / adjustments, and party/SIP links carry cascade logic.
function linkKind(
  t: Transaction,
  partyLinkedTx: Set<string>,
  sipLinkedTx: Set<string>
): "party" | "sip" | "transfer" | "adjustment" | undefined {
  if (t.transfer_group_id || t.category === TRANSFER_CATEGORY) return "transfer"
  if (t.category === ADJUSTMENT_CATEGORY) return "adjustment"
  if (partyLinkedTx.has(t.id)) return "party"
  if (sipLinkedTx.has(t.id)) return "sip"
  return undefined
}

// DESIGN.md section 3: every rupee amount in the product is mono and tabular.
// Replies arrive as plain prose, so the amounts are wrapped at render time
// rather than asking the model to emit markup.
const AMOUNT_IN_TEXT = /(₹\s?[\d,]+(?:\.\d+)?)/g

function withMonoAmounts(text: string): React.ReactNode {
  const parts = text.split(AMOUNT_IN_TEXT)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    AMOUNT_IN_TEXT.test(part) ? (
      <span key={i} className="font-mono tnum">
        {part.replace(/₹\s+/, "₹")}
      </span>
    ) : (
      part
    )
  )
}

export function AssistantChat() {
  const { user } = useUser()
  const { activeProfile } = useProfile()
  const queryClient = useQueryClient()
  const router = useRouter()
  const breakerRef = useRef(createFailureBreaker())

  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [input, setInput] = useState("")
  const [examples, setExamples] = useState<string[]>([])
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState("")
  const [speakReplies, setSpeakReplies] = useState(false)
  const [voiceIn, setVoiceIn] = useState(false)
  const [voiceOut, setVoiceOut] = useState(false)
  const sessionRef = useRef<VoiceSession | null>(null)
  // Synced in an effect, never assigned during render: writing a ref while
  // rendering is invalid under the React Compiler, and it is what left the
  // blog contents rail reading a stale closure.
  const speakRepliesRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [sessionList, setSessionList] = useState<ChatSession[] | null>(null) // non-null = list view open
  const listRef = useRef<HTMLDivElement>(null)
  const sessionsKey =
    user && activeProfile ? `finboom_assistant_sessions_${user.id}_${activeProfile.id}` : null

  const readSessions = useCallback((): ChatSession[] => {
    if (!sessionsKey) return []
    try {
      return JSON.parse(localStorage.getItem(sessionsKey) ?? "[]") as ChatSession[]
    } catch {
      return []
    }
  }, [sessionsKey])

  const writeSessions = useCallback(
    (list: ChatSession[]) => {
      if (!sessionsKey) return
      try {
        localStorage.setItem(sessionsKey, JSON.stringify(list.slice(0, SESSION_LIMIT)))
      } catch {
        /* storage unavailable */
      }
    },
    [sessionsKey]
  )

  // Restore the most recent session per profile (migrating the pre-sessions
  // single-thread history into a session on first run). Depend ONLY on the
  // stable storage key — depending on the user/profile objects re-ran this on
  // every provider re-render, resetting the session list & new-chat state the
  // moment the header buttons changed them.
  useEffect(() => {
    if (!sessionsKey) return
    let list = readSessions()
    try {
      const legacyKey = sessionsKey.replace("finboom_assistant_sessions_", "finboom_assistant_")
      const legacy = localStorage.getItem(legacyKey)
      if (list.length === 0 && legacy) {
        const msgs = JSON.parse(legacy) as ChatMessage[]
        if (msgs.length > 0) {
          list = [
            {
              id: crypto.randomUUID(),
              title: (msgs.find((m) => m.role === "user")?.content ?? "Chat").slice(0, 48),
              createdAt: new Date().toISOString(),
              messages: msgs,
            },
          ]
          writeSessions(list)
        }
        localStorage.removeItem(legacyKey)
      }
    } catch {
      /* malformed legacy history */
    }
    const latest = list[0]
    setActiveSessionId(latest?.id ?? crypto.randomUUID())
    setMessages(latest?.messages ?? [])
    setPending(null)
    setSessionList(null)
  }, [sessionsKey, readSessions, writeSessions])

  // Persist the active session (created lazily on its first message).
  useEffect(() => {
    if (!sessionsKey || !activeSessionId || messages.length === 0) return
    const list = readSessions()
    const idx = list.findIndex((s) => s.id === activeSessionId)
    const entry: ChatSession = {
      id: activeSessionId,
      title: (messages.find((m) => m.role === "user" && !m.hidden)?.content ?? "Chat").slice(0, 48),
      createdAt: idx >= 0 ? list[idx].createdAt : new Date().toISOString(),
      messages: messages.slice(-HISTORY_LIMIT),
    }
    if (idx >= 0) list[idx] = entry
    else list.unshift(entry)
    writeSessions(list)
  }, [messages, activeSessionId, sessionsKey, readSessions, writeSessions])

  // These suggestions execute for real, so they must not be constant: a fixed
  // "Spent 250 on groceries" would book the same row every time it is tapped.
  // Amounts vary per open, and the person is one of the user's own parties.
  useEffect(() => {
    if (!open || !user?.id) return
    let cancelled = false
    const rupees = (lo: number, hi: number) =>
      Math.round((lo + Math.random() * (hi - lo)) / 10) * 10

    ;(async () => {
      let person = ""
      try {
        const parties = await fetchTable<Party>("parties", user.id)
        if (parties.length > 0) {
          person = parties[Math.floor(Math.random() * parties.length)].name
        }
      } catch {
        /* offline or empty: fall back to a generic phrasing below */
      }
      if (cancelled) return

      const spends = [
        `Spent ${rupees(80, 400)} on groceries yesterday`,
        `Paid ${rupees(150, 900)} for petrol today`,
        `${rupees(200, 700)} on dinner last night`,
        `Auto fare ${rupees(40, 200)} this morning`,
      ]
      const lending = person
        ? [`${person} returned ${rupees(500, 5000)}`, `Lent ${person} ${rupees(500, 5000)}`]
        : [`Lent a friend ${rupees(500, 5000)}`]
      const questions = [
        "How much did I spend on food this month?",
        "What is my savings rate this month?",
        "Show my biggest expenses this month",
      ]
      const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]
      setExamples([pick(spends), pick(lending), pick(questions)])
    })()

    return () => {
      cancelled = true
    }
  }, [open, user?.id])

  // Capability detection has to run on the client: the recogniser is
  // vendor-prefixed and missing entirely in Firefox, so the mic is hidden
  // rather than offered and then failing on tap.
  useEffect(() => {
    setVoiceIn(isVoiceInputSupported())
    setVoiceOut(isVoiceOutputSupported())
    try {
      setSpeakReplies(localStorage.getItem("finboom_assistant_speak") === "1")
    } catch {
      /* storage unavailable */
    }
  }, [])

  useEffect(() => {
    speakRepliesRef.current = speakReplies
  }, [speakReplies])

  useEffect(() => () => sessionRef.current?.cancel(), [])

  function toggleSpeakReplies() {
    setSpeakReplies((prev) => {
      const next = !prev
      if (!next) stopSpeaking()
      try {
        localStorage.setItem("finboom_assistant_speak", next ? "1" : "0")
      } catch {
        /* storage unavailable */
      }
      return next
    })
  }

  // Category labels bias the choice between recognition alternatives, which
  // costs nothing and beats always taking the recogniser's first guess.
  // Landmarks for the minimap: only the turns the user sent. Assistant
  // replies are answers to those, so they are not what you scroll back for.
  const userTurns = useMemo(
    () =>
      messages
        .filter((m) => m.role === "user" && !m.hidden)
        .map((m) => ({ id: m.id, text: m.content })),
    [messages]
  )

  const voiceVocabulary = useMemo(
    () => [...VOICE_EXPENSE_CATS, ...VOICE_INCOME_CATS].map((c) => c.label),
    []
  )

  function toggleMic() {
    if (sessionRef.current) {
      // Second tap ends the turn now instead of waiting for silence.
      sessionRef.current.stop()
      return
    }
    stopSpeaking()
    setInterim("")
    const session = listen(
      {
        onInterim: setInterim,
        onFinal: (text) => {
          setInterim("")
          // Send straight away. Making the user tap again after speaking is
          // the single biggest source of felt latency in a voice loop.
          if (text) void send(text)
        },
        onError: (kind) => {
          setInterim("")
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              content:
                kind === "not-allowed"
                  ? "I need microphone access to listen. Enable it for this site and try again."
                  : kind === "no-speech"
                    ? "I did not catch that. Tap the mic and try again."
                    : "Speech recognition is unavailable right now. You can type instead.",
            },
          ])
        },
        onEnd: () => {
          sessionRef.current = null
          setListening(false)
        },
      },
      { vocabulary: voiceVocabulary }
    )
    if (!session) return
    sessionRef.current = session
    setListening(true)
  }

  function startNewChat() {
    setActiveSessionId(crypto.randomUUID())
    setMessages([])
    setPending(null)
    setSessionList(null)
  }

  function openSession(s: ChatSession) {
    setActiveSessionId(s.id)
    setMessages(s.messages)
    setPending(null)
    setSessionList(null)
  }

  function deleteSession(id: string) {
    const list = readSessions().filter((s) => s.id !== id)
    writeSessions(list)
    setSessionList(list)
    if (id === activeSessionId) {
      setActiveSessionId(crypto.randomUUID())
      setMessages([])
      setPending(null)
    }
  }

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, pending, busy, open])

  const buildContext = useCallback(async (): Promise<AssistantContext> => {
    const uid = user!.id
    const pid = activeProfile!.id
    const today = todayLocalISO()
    const month = today.slice(0, 7)
    // All transactions in one fetch: account balances need the full history,
    // and recent/month slices derive from it.
    const [accounts, parties, assets, budgets, allTx, partyTx, sips, sipPayments] =
      await Promise.all([
        fetchTable<Account>("accounts", uid),
        fetchTable<Party>("parties", uid),
        fetchTable<Asset>("assets", uid),
        fetchTable<Budget>("budgets", uid, {
          filters: [{ column: "month", op: "eq", value: month }],
        }),
        fetchTable<Transaction>("transactions", uid),
        fetchTable<PartyTransaction>("party_transactions", uid),
        fetchTable<Sip>("sips", uid),
        loadSipPayments(),
      ])

    const profileAccounts = accounts.filter((a) => a.profile_id === pid)
    const profileTx = allTx.filter((t) => t.profile_id === pid)
    const profileSips = sips.filter((s) => s.profile_id === pid)
    // Month-to-date, real cashflow only — the same window and filter the
    // Transactions page summary cards use.
    const monthTx = transactionsInMonth(profileTx, month).filter((t) => t.date <= today)
    const { income: incomeTotal, expense: expenseTotal } = sumCashflow(monthTx)
    const expenseByCategory: Record<string, number> = {}
    for (const t of monthTx) {
      if (t.type !== "expense" || isAccountMovement(t)) continue
      expenseByCategory[t.category] = (expenseByCategory[t.category] ?? 0) + Number(t.amount)
    }

    const profileTxIds = new Set(profileTx.map((t) => t.id))
    const scopedPartyTx = scopePartyTxToProfile(partyTx, profileTxIds)
    // Net balance per party: what they still owe (positive) or are owed.
    const balanceByParty = partyNetBalances(scopedPartyTx)

    const partyLinkedTx = new Set(
      partyTx.map((t) => t.linked_transaction_id).filter((id): id is string => !!id)
    )
    const sipLinkedTx = new Set(
      sipPayments.map((p) => p.transaction_id).filter((id): id is string => !!id)
    )
    // Single source of truth for paid/skipped: handles skipped rows and SIPs
    // whose investment expense was logged without a payment row.
    const sipStatus = sipStatusForMonth(profileSips, sipPayments, month, profileTx)
    const cards = summarizeCards(profileAccounts, allTx)
    const cardById = new Map(cards.cards.map((c) => [c.account.id, c]))

    return {
      today,
      month,
      accounts: profileAccounts.map((a) => {
        const card = cardById.get(a.id)
        return {
          id: a.id,
          name: a.name,
          type: a.type,
          balance: card ? card.balance : accountBalance(a, allTx),
          opening_date: a.opening_date,
          ...(card
            ? { outstanding: card.outstanding, available: card.available, dueDate: card.dueDate }
            : {}),
        }
      }),
      // Primary (starred) account wins; else the last one used on this profile
      // (only ids that still exist on this profile).
      defaultAccountId: getPreferredAccountId(pid, profileAccounts) || undefined,
      parties: parties.map((p) => ({
        id: p.id,
        name: p.name,
        balance: balanceByParty.get(p.id) ?? 0,
      })),
      assets: assets
        .filter((a) => a.profile_id === pid)
        .map((a) => ({
          id: a.id,
          name: a.name,
          asset_class: a.asset_class,
          current_value: Number(a.current_value),
        })),
      budgets: budgets
        .filter((b) => b.profile_id === pid)
        .map((b) => ({ category: b.category, amount: Number(b.amount) })),
      sips: profileSips
        .filter((s) => s.active)
        .map((s) => ({
          id: s.id,
          name: s.name,
          amount: Number(s.amount),
          paidThisMonth: sipStatus.paidIds.has(s.id),
          skippedThisMonth: sipStatus.skippedIds.has(s.id),
        })),
      recentTransactions: [...profileTx]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 25)
        .map((t) => {
          const linked = linkKind(t, partyLinkedTx, sipLinkedTx)
          return {
            id: t.id,
            type: t.type,
            amount: Number(t.amount),
            category: t.category,
            description: t.description || undefined,
            date: t.date,
            ...(linked ? { linked } : {}),
          }
        }),
      stats: {
        incomeTotal,
        expenseTotal,
        expenseByCategory,
        totalAssetValue: assets
          .filter((a) => a.profile_id === pid)
          .reduce((s, a) => s + Number(a.current_value), 0),
        // Money actually held — cards are dues, not cash (dashboard parity).
        totalAccountBalance: cashAndBankAccounts(profileAccounts).reduce(
          (s, a) => s + accountBalance(a, allTx),
          0
        ),
        cardDues: cards.totalOutstanding,
      },
    }
  }, [user, activeProfile])

  // Read-only lookups the model can request beyond the standing snapshot.
  // Results go back as a hidden "[DATA]" message; never needs confirmation.
  async function runQuery(q: Extract<AssistantAction, { kind: "query" }>): Promise<unknown> {
    const uid = user!.id
    const pid = activeProfile!.id
    if (q.scope === "party_ledger") {
      const [partyRows, allTx] = await Promise.all([
        fetchTable<PartyTransaction>("party_transactions", uid, {
          filters: [{ column: "party_id", op: "eq", value: q.party_id! }],
        }),
        fetchTable<Transaction>("transactions", uid),
      ])
      const profileTxIds = new Set(allTx.filter((t) => t.profile_id === pid).map((t) => t.id))
      const txs = scopePartyTxToProfile(partyRows, profileTxIds)
      const netOwedToUser = partyNetBalances(txs).get(q.party_id!) ?? 0
      const entries = [...txs]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => ({ date: t.date, type: t.type, amount: Number(t.amount), due_date: t.due_date ?? null }))
      return { scope: "party_ledger", netOwedToUser, entries: entries.slice(-20) }
    }
    const today = todayLocalISO()
    const from = q.date_from ?? `${Number(today.slice(0, 4)) - 1}${today.slice(4, 10)}`
    const to = q.date_to ?? today
    const txs = await fetchTable<Transaction>("transactions", uid, {
      filters: [
        { column: "date", op: "gte", value: from },
        { column: "date", op: "lte", value: to },
      ],
    })
    const matched = txs.filter(
      (t) =>
        t.profile_id === pid &&
        (!q.category || t.category === q.category) &&
        (!q.type || t.type === q.type)
    )
    // Transfers and adjustments are not spending or earning; keep income and
    // expense apart so "how much did I spend" is never an income+expense sum.
    const real = matched.filter((t) => !isAccountMovement(t))
    const { income, expense, surplus } = sumCashflow(real)
    const incomeByCategory: Record<string, number> = {}
    const expenseByCategory: Record<string, number> = {}
    for (const t of real) {
      const map = t.type === "income" ? incomeByCategory : expenseByCategory
      map[t.category] = (map[t.category] ?? 0) + Number(t.amount)
    }
    const sample = [...real]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 10)
      .map((t) => ({
        id: t.id,
        date: t.date,
        type: t.type,
        amount: Number(t.amount),
        category: t.category,
        description: t.description ?? null,
      }))
    return {
      scope: "transactions",
      from,
      to,
      count: real.length,
      income,
      expense,
      surplus,
      incomeByCategory,
      expenseByCategory,
      movementsExcluded: matched.length - real.length,
      sample,
    }
  }

  // One model round-trip; auto-runs read-only queries and feeds the result
  // back (max 2 rounds) so "spends on food in June" works without confirms.
  async function converse(history: ChatMessage[], depth: number): Promise<void> {
    const context = await buildContext()
    const res = await fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: history.map(({ role, content }) => ({ role, content })),
        context,
      }),
    })
    const data = (await res.json()) as AssistantResponse & { error?: string }
    if (!res.ok) throw new Error(data.error || "Request failed")

    if (data.action?.kind === "query" && depth < 2) {
      const result = await runQuery(data.action)
      const dataMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: `[DATA] ${JSON.stringify(result)}`,
        hidden: true,
      }
      setMessages((prev) => [...prev, dataMsg])
      await converse([...history, dataMsg], depth + 1)
      return
    }

    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.reply,
        ...(data.options?.length ? { options: data.options } : {}),
      },
    ])
    // Closes the hands-free loop: a follow-up like "from Cash or Bank?" is
    // read aloud so it can be answered by voice without looking at the screen.
    if (speakRepliesRef.current) speak(data.reply)
    // Navigation needs no confirmation card: it moves the view, never data.
    // The panel lives in the dashboard layout, so the chat stays open.
    if (data.action?.kind === "navigate") {
      router.push(data.action.path)
      return
    }
    if (data.action && data.action.kind !== "query") setPending(data.action)
  }

  async function send(textArg?: string) {
    const text = (textArg ?? input).trim()
    if (!text || busy || !user || !activeProfile) return
    setInput("")
    setPending(null)
    const next: ChatMessage[] = [...messages, { id: crypto.randomUUID(), role: "user", content: text }]
    setMessages(next)
    setBusy(true)
    try {
      await converse(next, 0)
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: err instanceof Error ? err.message : "Something went wrong. Please try again.",
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  // Executes a confirmed action through the SAME offline-layer calls the
  // manual modals make, and returns the receipt + undo plan.
  async function execute(action: PendingAction): Promise<{ receipt: string; undo: UndoPlan }> {
    const uid = user!.id
    const pid = activeProfile!.id

    // Resolve a model-supplied account id against THIS profile's accounts,
    // with the full transaction history the balance guards need. `strict`
    // rejects unknown ids (a hallucinated or other-profile id must never be
    // written); non-strict is for an existing row whose account may be gone.
    async function resolveAccount(
      accountId: string | null | undefined,
      { strict = true }: { strict?: boolean } = {}
    ): Promise<{ account: Account | undefined; allTx: Transaction[] }> {
      const [accounts, allTx] = await Promise.all([
        fetchTable<Account>("accounts", uid),
        fetchTable<Transaction>("transactions", uid),
      ])
      if (!accountId) return { account: undefined, allTx }
      const account = accounts.find((a) => a.id === accountId && a.profile_id === pid)
      if (!account && strict) throw new Error("That account isn't on this profile: pick one from the list.")
      return { account, allTx }
    }

    // Refresh the per-profile default source, same as the manual modals.
    function rememberLastAccount(accountId: string) {
      try {
        localStorage.setItem(`finboom_last_account_${pid}`, accountId)
      } catch {
        /* storage unavailable */
      }
    }

    if (action.kind === "add_transaction") {
      // Same guards as the manual modal: pickable category, no future date,
      // not before the account's opening date, no overdraft / over-limit.
      if (!isValidCategoryFor(action.type, action.category)) {
        throw new Error("That category can't be used for a regular transaction.")
      }
      const { account, allTx } = await resolveAccount(action.account_id)
      const dateError = transactionDateError(action.date, account)
      if (dateError) throw new Error(dateError)
      if (action.type === "expense" && account) {
        const guard = spendGuardFor(account, allTx, action.amount)
        if (guard) throw new Error(guard)
      }
      const { data, error } = await insertRow<{ id: string }>("transactions", {
        user_id: uid,
        profile_id: pid,
        type: action.type,
        category: action.category,
        amount: action.amount,
        description: action.description || null,
        date: action.date,
        currency: "INR",
        account_id: action.account_id ?? null,
      })
      if (error || !data) throw new Error(error || "Insert failed")
      // Refresh the per-profile default source, same as the manual modal.
      if (account) rememberLastAccount(account.id)
      return {
        receipt: `Added ${action.summary}`,
        undo: { type: "delete", rows: [{ table: "transactions", id: data.id }] },
      }
    }

    if (action.kind === "add_party_transaction") {
      const moneyOut = action.type === "lent" || action.type === "paid_back"
      // Guards run before anything is written so a rejection leaves no
      // half-recorded entry behind (mirrors the party modal).
      const { account, allTx } = await resolveAccount(action.account_id)
      const dateError = transactionDateError(action.date, account)
      if (dateError) throw new Error(dateError)
      if (moneyOut && account) {
        const guard = spendGuardFor(account, allTx, action.amount)
        if (guard) throw new Error(guard)
      }

      let partyId = action.party_id
      const created: Array<{ table: string; id: string }> = []
      // Existing party: use its real name so the linked transaction reads
      // "Lent to Rahul" exactly like the modal writes it.
      let partyName = partyId
        ? ((await fetchTable<Party>("parties", uid)).find((p) => p.id === partyId)?.name ?? "")
        : ""
      if (!partyId) {
        const { data, error } = await insertRow<{ id: string }>("parties", {
          user_id: uid,
          name: action.new_party_name!.trim(),
        })
        if (error || !data) throw new Error(error || "Could not create party")
        partyId = data.id
        partyName = action.new_party_name!.trim()
        created.push({ table: "parties", id: data.id })
      }
      const { data: pt, error: ptError } = await insertRow<{ id: string }>("party_transactions", {
        user_id: uid,
        party_id: partyId,
        type: action.type,
        amount: action.amount,
        currency: "INR",
        date: action.date,
        due_date: action.due_date || null,
        notes: action.notes || null,
      })
      if (ptError || !pt) throw new Error(ptError || "Insert failed")
      created.push({ table: "party_transactions", id: pt.id })

      // Mirror the manual modal: auto-create the linked income/expense so
      // cash-flow views stay consistent.
      const name = partyName || "Party"
      const descriptions = {
        received_back: `Received back from ${name}`,
        paid_back: `Paid back to ${name}`,
        lent: `Lent to ${name}`,
        borrowed: `Borrowed from ${name}`,
      }
      const { data: tx } = await insertRow<{ id: string }>("transactions", {
        user_id: uid,
        profile_id: pid,
        type: moneyOut ? "expense" : "income",
        category: "other",
        amount: action.amount,
        description: descriptions[action.type],
        date: action.date,
        currency: "INR",
        account_id: account?.id ?? null,
      })
      if (tx) {
        created.push({ table: "transactions", id: tx.id })
        await updateRow("party_transactions", pt.id, { linked_transaction_id: tx.id })
      }
      if (account) rememberLastAccount(account.id)
      return {
        receipt: `Recorded ${action.summary}`,
        undo: { type: "delete", rows: created.reverse() },
      }
    }

    if (action.kind === "add_asset") {
      const { data, error } = await insertRow<{ id: string }>("assets", {
        user_id: uid,
        profile_id: pid,
        name: action.name.trim(),
        asset_class: action.asset_class,
        current_value: action.current_value,
        invested_value: action.invested_value ?? action.current_value,
        currency: "INR",
      })
      if (error || !data) throw new Error(error || "Insert failed")
      return {
        receipt: `Added ${action.summary}`,
        undo: { type: "delete", rows: [{ table: "assets", id: data.id }] },
      }
    }

    if (action.kind === "update_asset") {
      const assets = await fetchTable<Asset>("assets", uid)
      const current = assets.find((a) => a.id === action.asset_id)
      if (!current) throw new Error("That asset no longer exists.")
      const patch: Record<string, unknown> = {}
      if (action.current_value !== undefined) patch.current_value = action.current_value
      if (action.invested_value !== undefined) patch.invested_value = action.invested_value
      const { error } = await updateRow("assets", action.asset_id, patch)
      if (error) throw new Error(error)
      return {
        receipt: `Updated ${action.summary}`,
        undo: {
          type: "revert",
          targets: [
            {
              table: "assets",
              id: action.asset_id,
              prev: {
                current_value: Number(current.current_value),
                invested_value: Number(current.invested_value),
              },
            },
          ],
        },
      }
    }

    if (action.kind === "update_transaction" || action.kind === "delete_transaction") {
      const rows = await fetchTable<Transaction>("transactions", uid, {
        filters: [{ column: "id", op: "eq", value: action.transaction_id }],
      })
      const current = rows[0]
      if (!current) throw new Error("That transaction no longer exists.")

      const sipPayments = await loadSipPayments()
      const isSipLinked = sipPayments.some((p) => p.transaction_id === current.id)
      const isMovement = !!current.transfer_group_id || isAccountMovement(current)

      if (action.kind === "update_transaction") {
        // Transfer legs and adjustments are managed from Cash & Bank —
        // patching one row would desync the other leg / the balance fix.
        if (isMovement) {
          throw new Error(
            current.transfer_group_id
              ? "That's one leg of a transfer: transfers are managed from Cash & Bank. You can delete it (both legs go) but not edit it."
              : "That's a balance adjustment: adjustments are managed from Cash & Bank."
          )
        }
        // A SIP payment's expense is managed by the SIP flow — editing it
        // would desync the sip_payments row's amount/date.
        if (isSipLinked) {
          throw new Error(
            "That transaction is a SIP payment: unmark the SIP for that month instead of editing it directly."
          )
        }
        const linkedParty = (
          await fetchTable<PartyTransaction>("party_transactions", uid, {
            filters: [{ column: "linked_transaction_id", op: "eq", value: current.id }],
          })
        )[0]
        if (linkedParty && action.type !== undefined && action.type !== current.type) {
          throw new Error(
            "This transaction backs a party entry: flipping income/expense would break that link. Edit the party entry instead."
          )
        }
        const patch: Record<string, unknown> = {}
        const prev: Record<string, unknown> = {}
        for (const key of ["amount", "category", "type", "description", "date"] as const) {
          if (action[key] !== undefined) {
            patch[key] = action[key]
            prev[key] = current[key] ?? null
          }
        }
        // Validate the merged row the way the edit modal does: category must
        // fit the (possibly new) type, the date must be usable for the tagged
        // account, and an expense must still fit the account's balance/limit —
        // excluding this row's own old contribution.
        const next = { ...current, ...patch } as Transaction
        if (!isValidCategoryFor(next.type, next.category)) {
          throw new Error(`"${next.category}" isn't a valid ${next.type} category.`)
        }
        const { account, allTx } = await resolveAccount(current.account_id, { strict: false })
        const dateError = transactionDateError(next.date, account)
        if (dateError) throw new Error(dateError)
        if (next.type === "expense" && account) {
          const guard = spendGuardFor(account, allTx, Number(next.amount), current.id)
          if (guard) throw new Error(guard)
        }
        const { error } = await updateRow("transactions", current.id, patch)
        if (error) throw new Error(error)
        const targets = [{ table: "transactions", id: current.id, prev }]

        // Keep the backing party entry in sync when money facts change —
        // otherwise the party ledger and cash flow drift apart.
        if (linkedParty && (action.amount !== undefined || action.date !== undefined)) {
          const pPatch: Record<string, unknown> = {}
          const pPrev: Record<string, unknown> = {}
          if (action.amount !== undefined) {
            pPatch.amount = action.amount
            pPrev.amount = Number(linkedParty.amount)
          }
          if (action.date !== undefined) {
            pPatch.date = action.date
            pPrev.date = linkedParty.date
          }
          const { error: pError } = await updateRow("party_transactions", linkedParty.id, pPatch)
          if (!pError) targets.push({ table: "party_transactions", id: linkedParty.id, prev: pPrev })
        }
        return {
          receipt: `Updated ${action.summary}${linkedParty ? " (party entry updated too)" : ""}`,
          undo: { type: "revert", targets },
        }
      }

      // delete_transaction — one shared cascade with the Transactions page:
      // every transfer leg, backing party entries and the cached SIP payment
      // go together, and every removed row is captured for Undo.
      const result = await deleteTransactionWithLinks(uid, current, { sipPayments })
      if (result.error && result.deleted.length === 0) throw new Error(result.error)
      const notes: string[] = []
      if (result.deleted.length > 1) notes.push(`${result.deleted.length} transfer legs removed`)
      if (result.deletedPartyTransactions.length) notes.push("linked party entry removed")
      if (isSipLinked) notes.push("SIP no longer marked paid for that month")
      if (result.error) notes.push(`some rows could not be removed: ${result.error}`)
      return {
        receipt: `Deleted ${action.summary}${notes.length ? ` (${notes.join("; ")})` : ""}`,
        undo: {
          type: "restore",
          rows: [
            ...result.deleted.map((t) => ({
              table: "transactions",
              row: t as unknown as Record<string, unknown>,
            })),
            ...result.deletedPartyTransactions.map((p) => ({
              table: "party_transactions",
              row: p as unknown as Record<string, unknown>,
            })),
          ],
        },
      }
    }

    if (action.kind === "mark_sip_paid") {
      // The SIP API owns this logic: dedupe per month, reconcile an already-
      // logged investment expense, create + link the expense otherwise.
      const res = await fetch("/api/sip-payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sipId: action.sip_id, monthKey: action.month }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Could not mark the SIP paid")
      return {
        receipt: `Marked ${action.summary}${data.reconciled ? " (matched an existing expense)" : ""}`,
        undo: { type: "sip_unmark", paymentId: data.payment.id as string },
      }
    }

    if (action.kind === "query" || action.kind === "navigate") {
      // Read-only queries and navigation run straight from converse(), never
      // through a confirmation card.
      throw new Error("This doesn't need confirmation.")
    }

    // set_budget: update the month's row when it exists, else insert.
    const budgets = await fetchTable<Budget>("budgets", uid, {
      filters: [{ column: "month", op: "eq", value: action.month }],
    })
    const existing = budgets.find(
      (b) => b.profile_id === pid && b.category === action.category
    )
    if (existing) {
      const { error } = await updateRow("budgets", existing.id, { amount: action.amount })
      if (error) throw new Error(error)
      return {
        receipt: `Set ${action.summary}`,
        undo: {
          type: "revert",
          targets: [{ table: "budgets", id: existing.id, prev: { amount: Number(existing.amount) } }],
        },
      }
    }
    const { data, error } = await insertRow<{ id: string }>("budgets", {
      user_id: uid,
      profile_id: pid,
      month: action.month,
      category: action.category,
      amount: action.amount,
    })
    if (error || !data) throw new Error(error || "Insert failed")
    return {
      receipt: `Set ${action.summary}`,
      undo: { type: "delete", rows: [{ table: "budgets", id: data.id }] },
    }
  }

  async function confirm() {
    if (!pending || busy) return
    setBusy(true)
    try {
      const kind = pending.kind
      const { receipt, undo } = await execute(pending)
      breakerRef.current.recordSuccess(kind)
      setPending(null)
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "assistant", content: receipt, receipt, undo },
      ])
      queryClient.invalidateQueries()
    } catch (err) {
      // The action failed (e.g. overdraft guard) — retrying the same one
      // would fail identically, so drop the Confirm card with the message.
      const tripped = breakerRef.current.recordFailure(pending.kind)
      setPending(null)
      const reason = err instanceof Error ? err.message : "unknown error"
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: tripped
            ? `Couldn't do that: ${reason}. This has failed three times in a row, so I'll stop retrying. Please check the details or do it from the page directly.`
            : `Couldn't do that: ${reason}`,
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  async function undoMessage(msg: ChatMessage) {
    if (!msg.undo || msg.undone || busy) return
    setBusy(true)
    try {
      if (msg.undo.type === "delete") {
        for (const row of msg.undo.rows) await deleteRow(row.table, row.id)
      } else if (msg.undo.type === "revert") {
        for (const t of msg.undo.targets) await updateRow(t.table, t.id, t.prev)
      } else if (msg.undo.type === "restore") {
        for (const r of msg.undo.rows) await insertRow(r.table, r.row)
      } else {
        await fetch("/api/sip-payments", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId: msg.undo.paymentId }),
        })
      }
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, undone: true } : m)))
      queryClient.invalidateQueries()
    } finally {
      setBusy(false)
    }
  }

  if (!user || !activeProfile) return null

  return (
    <>
      {/* Trigger: a rounded pill docked at the bottom, like a chat bubble
          waiting to be tapped. Sits above the mobile bottom nav. */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          // The tour is a full-screen z-[200] surface; without this the
          // launcher floats over its Back button and steals the tap.
          data-hide-during-tour=""
          aria-label="Open FinBoom assistant"
          className="fixed z-50 bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:right-6 flex items-center gap-2.5 pl-4 pr-5 py-3 rounded-full bg-surface border border-ink-12 overlay-panel active:scale-[0.97] transition whitespace-nowrap"
        >
          <Sparkles className="w-5 h-5 text-accent" />
          <span className="text-sm font-medium text-ink">Ask FinBoom…</span>
        </button>
      )}

      {open && (
        <div className="fixed z-50 inset-x-0 bottom-0 lg:inset-auto lg:bottom-6 lg:right-6 lg:w-[400px] flex flex-col h-[75vh] lg:h-[600px] bg-surface rounded-t-xl lg:rounded-xl overlay-panel border border-ink-12">
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.04] dark:border-white/[0.06]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent" />
              <p className="text-sm font-semibold text-ink">Assistant</p>
            </div>
            <div className="flex items-center gap-0.5">
              {voiceOut && (
                <button
                  onClick={toggleSpeakReplies}
                  aria-pressed={speakReplies}
                  aria-label={speakReplies ? "Mute spoken replies" : "Speak replies aloud"}
                  title={speakReplies ? "Speaking replies" : "Replies muted"}
                  className={`p-1.5 rounded-lg transition-colors ${
                    speakReplies ? "text-accent bg-accent-wash" : "text-ink-44 hover:bg-ink-06"
                  }`}
                >
                  {speakReplies ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              )}
              <button
                onClick={() => setSessionList(sessionList ? null : readSessions())}
                aria-label="Chat history"
                className="p-1.5 rounded-lg text-ink-44 hover:bg-ink-06 hover:text-ink transition-colors"
              >
                <History className="w-4 h-4 text-ink-44" />
              </button>
              <button
                onClick={startNewChat}
                aria-label="New chat"
                className="p-1.5 rounded-lg text-ink-44 hover:bg-ink-06 hover:text-ink transition-colors"
              >
                <Plus className="w-4 h-4 text-ink-44" />
              </button>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="p-1.5 rounded-lg text-ink-44 hover:bg-ink-06 hover:text-ink transition-colors"
              >
                <X className="w-4 h-4 text-ink-44" />
              </button>
            </div>
          </div>

          {sessionList && (
            <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-3 space-y-1.5">
              {sessionList.length === 0 && (
                <p className="text-sm text-ink-44 text-center pt-6">No past chats yet.</p>
              )}
              {sessionList.map((s) => (
                <div
                  key={s.id}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 cursor-pointer hover:bg-ink-06 ${
                    s.id === activeSessionId ? "bg-black/[0.05] dark:bg-white/[0.08]" : ""
                  }`}
                  onClick={() => openSession(s)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink truncate">{s.title}</p>
                    <p className="text-[11px] text-ink-44">
                      {new Date(s.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteSession(s.id)
                    }}
                    aria-label={`Delete chat ${s.title}`}
                    className="p-1.5 rounded-full hover:bg-ink-06 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-ink-44" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {!sessionList && (
          <div className="relative flex-1 min-h-0">
          <div ref={listRef} className="h-full overflow-y-auto no-scrollbar px-4 py-2">
            {messages.length === 0 && (
              /* An empty state should say what the surface is for and let you
                 start from it. These were dead text; they now run. */
              <div className="pt-2">
                <p className="text-[15px] text-ink leading-snug">
                  Tell me what happened, in your own words.
                </p>
                <p className="text-[13px] text-ink-44 mt-1">
                  I&apos;ll do the bookkeeping.
                </p>
                {examples.length > 0 && (
                <>
                <p className="label-mono mt-5 mb-2">Try one</p>
                <div className="ruled-list border-t border-ink-12">
                  {examples.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => send(example)}
                      className="ruled-row w-full text-left flex items-center gap-2.5 py-2.5 text-[14px] text-ink"
                    >
                      <CornerDownLeft className="w-3.5 h-3.5 text-ink-26 shrink-0" aria-hidden="true" />
                      <span className="min-w-0">{example}</span>
                    </button>
                  ))}
                </div>
                </>
                )}
              </div>
            )}
            {/* A ruled transcript, not chat bubbles. DESIGN.md: a bubble is a
                card, and cards are for real hierarchy, so turns are grouped by
                a hairline and a mono speaker label instead. It also gives the
                text the full panel width rather than capping it at 85%. */}
            {messages.filter((m) => !m.hidden).map((m) => (
              <div
                key={m.id}
                data-turn-id={m.id}
                className="py-3 first:pt-1 border-t border-ink-12 first:border-t-0 scroll-mt-2"
              >
                <p className="label-mono mb-1.5">
                  {m.role === "user" ? "You" : m.receipt ? "Logged" : "FinBoom"}
                </p>
                <div
                  className={`text-[15px] leading-[1.6] break-words ${
                    m.receipt ? "text-gain" : "text-ink"
                  }`}
                >
                  {m.receipt && <Check className="inline w-4 h-4 mr-1.5 -mt-0.5" />}
                  {withMonoAmounts(m.content)}
                  {m.undo && !m.undone && (
                    <button
                      onClick={() => undoMessage(m)}
                      className="ml-2 inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
                    >
                      <Undo2 className="w-3 h-3" /> Undo
                    </button>
                  )}
                  {m.undone && <span className="ml-2 text-xs opacity-70">(undone)</span>}
                  {/* Quick-reply chips: only on the newest message, gone once answered */}
                  {m.options &&
                    m === messages.filter((x) => !x.hidden).at(-1) &&
                    !pending &&
                    !busy && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {m.options.map((o) => (
                          <button
                            key={o}
                            onClick={() => void send(o)}
                            className="px-3 py-1.5 rounded-lg text-[13px] bg-surface border border-ink-12 text-ink-64 hover:border-ink-26 hover:text-ink active:scale-[0.97] transition"
                          >
                            {o}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-1.5 text-ink-44 pl-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="text-xs">Thinking…</span>
              </div>
            )}
          </div>
            <TurnMinimap scrollRef={listRef} turns={userTurns} />
          </div>
          )}

          {pending && !sessionList && (
            <div className="mx-4 mb-2 p-3 rounded-xl border border-accent/25 bg-accent/[0.06]">
              <p className="text-xs font-medium uppercase tracking-wide text-accent">Confirm</p>
              <p className="mt-1 text-sm text-ink break-words">{pending.summary}</p>
              <div className="mt-2.5 flex gap-2">
                <button
                  onClick={confirm}
                  disabled={busy}
                  className="flex-1 py-2 rounded-lg text-sm font-semibold bg-ink text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setPending(null)}
                  disabled={busy}
                  className="flex-1 py-2 rounded-lg text-sm font-medium bg-ink-06 text-ink hover:bg-ink-12 disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {!sessionList && (
          <div className="p-3 border-t border-black/[0.04] dark:border-white/[0.06]">
            {/* Interim text appears while speaking, so the loop never shows a
                blank field, and a misheard amount can be caught before the
                confirm step. */}
            {(listening || interim) && (
              <div className="flex items-start gap-2 mb-2 px-1">
                <span className="mt-1 w-1.5 h-1.5 rounded-full bg-accent shrink-0 motion-safe:animate-pulse" />
                <p className="flex-1 text-[13px] leading-snug text-ink-64 min-w-0">
                  {interim || "Listening…"}
                </p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    void send()
                  }
                }}
                placeholder={listening ? "Listening…" : 'e.g. "I spent 10 rs for tea"'}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-surface border border-ink-12 text-sm text-ink placeholder:text-ink-44 outline-none focus:ring-2 focus:ring-accent/40"
              />
              {voiceIn && (
                <button
                  onClick={toggleMic}
                  disabled={busy}
                  aria-label={listening ? "Stop listening" : "Speak"}
                  aria-pressed={listening}
                  className={`p-2.5 rounded-lg border transition-colors disabled:opacity-40 ${
                    listening
                      ? "border-accent text-accent bg-accent-wash"
                      : "border-ink-12 text-ink-64 hover:bg-ink-06 hover:text-ink"
                  }`}
                >
                  {listening ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              <button
                onClick={() => void send()}
                disabled={busy || !input.trim()}
                aria-label="Send"
                className="p-2.5 rounded-lg bg-ink text-primary-foreground transition-colors disabled:bg-ink-12 disabled:text-ink-26 hover:bg-ink-64"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
          )}
        </div>
      )}
    </>
  )
}
