"use client"

import { useEffect, useState } from "react"
import { useUser, useAuth } from "@/hooks/use-auth"
import { createClient } from "@/utils/supabase/client"
import { Settings, Download, Globe, Trash2, LogOut, Moon, Sun, RefreshCw, Lock, Mail, Smartphone } from "lucide-react"
import { PinSetup } from "@/components/pin-lock"
import { CURRENCIES } from "@/lib/constants"
import { CustomSelect } from "@/components/custom-select"
import { useAppDialog } from "@/components/app-dialog"
import { useCurrency } from "@/hooks/use-currency"
import { useThemePreference } from "@/hooks/use-theme-preference"
import { APP_DOWNLOAD_URL, DESKTOP_DOWNLOADS } from "@/lib/site"
import { CreatorCredit } from "@/components/creator-credit"

type EmailChannelKey = "reminders" | "weekly_summary" | "blog"
type EmailPrefsState = Record<EmailChannelKey, boolean>

const EMAIL_CHANNELS: { key: EmailChannelKey; title: string; description: string }[] = [
  { key: "reminders", title: "Reminders & alerts", description: "SIP debits, due payments and goal milestones." },
  { key: "weekly_summary", title: "Weekly net-worth report", description: "A weekly summary of how your wealth changed." },
  { key: "blog", title: "New articles", description: "Occasional money guides from the FinBoom blog." },
]

export default function SettingsPage() {
  const { user } = useUser()
  const { signOut } = useAuth()
  const { currency, setCurrency, refreshRates, loading: ratesLoading, lastUpdated } = useCurrency()
  const [fetchingRates, setFetchingRates] = useState(false)
           const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true)

  useEffect(() => {
    const goOnline = () => setIsOnline(true)
    const goOffline = () => setIsOnline(false)
    window.addEventListener("online", goOnline)
    window.addEventListener("offline", goOffline)
    return () => { window.removeEventListener("online", goOnline); window.removeEventListener("offline", goOffline) }
  }, [])
  const [theme, setTheme] = useThemePreference()
  const [exporting, setExporting] = useState(false)
  const [emailPrefs, setEmailPrefs] = useState<EmailPrefsState | null>(null)
  const [savingPref, setSavingPref] = useState<EmailChannelKey | null>(null)
  const [prefsError, setPrefsError] = useState<string | null>(null)
  const loading = !user

  useEffect(() => {
    let active = true
    fetch("/api/email/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.reminders === "boolean") setEmailPrefs(d as EmailPrefsState)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  async function toggleEmailPref(channel: EmailChannelKey) {
    if (!emailPrefs || savingPref) return
    const previous = emailPrefs
    const next = { ...emailPrefs, [channel]: !emailPrefs[channel] }
    setEmailPrefs(next)
    setSavingPref(channel)
    setPrefsError(null)
    try {
      const res = await fetch("/api/email/preferences", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ [channel]: next[channel] }),
      })
      if (!res.ok) throw new Error("save failed")
      const data = await res.json()
      if (typeof data.reminders === "boolean") setEmailPrefs(data as EmailPrefsState)
    } catch {
      setEmailPrefs(previous)
      setPrefsError("Couldn’t save your preference. Please try again.")
    } finally {
      setSavingPref(null)
    }
  }

  async function saveCurrency(newCurrency: string) {
    setCurrency(newCurrency)
  }

  async function exportData(format: "csv" | "json") {
    setExporting(true)
    const supabase = createClient()

    const [
      assetsRes,
      liabilitiesRes,
      transactionsRes,
      goalsRes,
      snapshotsRes,
      profilesRes,
      partiesRes,
      partyTxRes,
      budgetsRes,
    ] = await Promise.all([
      supabase.from("assets").select("*").eq("user_id", user!.id),
      supabase.from("liabilities").select("*").eq("user_id", user!.id),
      supabase.from("transactions").select("*").eq("user_id", user!.id),
      supabase.from("goals").select("*").eq("user_id", user!.id),
      supabase.from("snapshots").select("*").eq("user_id", user!.id),
      supabase.from("profiles").select("*").eq("user_id", user!.id),
      supabase.from("parties").select("*").eq("user_id", user!.id),
      supabase.from("party_transactions").select("*").eq("user_id", user!.id),
      supabase.from("budgets").select("*").eq("user_id", user!.id),
    ])

    const data = {
      profiles: profilesRes.data || [],
      assets: assetsRes.data || [],
      liabilities: liabilitiesRes.data || [],
      transactions: transactionsRes.data || [],
      goals: goalsRes.data || [],
      snapshots: snapshotsRes.data || [],
      parties: partiesRes.data || [],
      partyTransactions: partyTxRes.data || [],
      budgets: budgetsRes.data || [],
      exportedAt: new Date().toISOString(),
    }

    let blob: Blob
    let filename: string
    const dateStr = new Date().toISOString().slice(0, 10)

    if (format === "json") {
      blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
      filename = `finboom-export-${dateStr}.json`
    } else {
      // CSV — one sheet per table, separated by headers
      const sections: string[] = []

      const toCsv = (label: string, rows: Record<string, unknown>[]) => {
        if (!rows.length) return `# ${label}\n(no data)\n`
        const keys = Object.keys(rows[0])
        const header = keys.join(",")
        const lines = rows.map(r =>
          keys.map(k => {
            const v = r[k]
            const s = v == null ? "" : String(v)
            return s.includes(",") || s.includes('"') || s.includes("\n")
              ? `"${s.replace(/"/g, '""')}"`
              : s
          }).join(",")
        )
        return `# ${label}\n${header}\n${lines.join("\n")}\n`
      }

      sections.push(toCsv("Profiles", data.profiles))
      sections.push(toCsv("Assets", data.assets))
      sections.push(toCsv("Liabilities", data.liabilities))
      sections.push(toCsv("Transactions", data.transactions))
      sections.push(toCsv("Goals", data.goals))
      sections.push(toCsv("Snapshots", data.snapshots))
      sections.push(toCsv("Parties", data.parties))
      sections.push(toCsv("Party Transactions", data.partyTransactions))
      sections.push(toCsv("Budgets", data.budgets))

      blob = new Blob([sections.join("\n")], { type: "text/csv" })
      filename = `finboom-export-${dateStr}.csv`
    }

    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)

    setExporting(false)
  }

  const { showConfirm } = useAppDialog()

  async function deleteAccount() {
    if (!(await showConfirm("Are you sure? This will permanently delete all your data. This cannot be undone.", { title: "Delete Account", destructive: true, confirmLabel: "Delete Everything" }))) return
    await showConfirm("Last chance! This action cannot be reversed.", {
      title: "Final Confirmation",
      destructive: true,
      confirmLabel: "Yes, Delete",
      onConfirm: async () => {
        const supabase = createClient()
        await Promise.all([
          supabase.from("assets").delete().eq("user_id", user!.id),
          supabase.from("liabilities").delete().eq("user_id", user!.id),
          supabase.from("transactions").delete().eq("user_id", user!.id),
          supabase.from("goals").delete().eq("user_id", user!.id),
          supabase.from("snapshots").delete().eq("user_id", user!.id),
          supabase.from("health_checks").delete().eq("user_id", user!.id),
          supabase.from("profiles").delete().eq("user_id", user!.id),
        ])
        signOut()
      },
    })
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-7 w-24 rounded-lg" />
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="liquid-glass rounded-2xl p-5 space-y-3">
            <div className="skeleton h-4 w-32 rounded-lg" />
            <div className="skeleton h-9 w-full rounded-xl" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4" data-tour-page="settings">
      {/* Header */}
      <div data-tour-el="settings-header">
        <h1 className="text-xl font-bold text-ink">Settings</h1>
        <p className="text-sm text-ink-44">Manage your preferences</p>
      </div>

      {/* Account */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-3 flex items-center gap-2">
          <Settings className="w-4 h-4" /> Account
        </h3>
        <div className="flex items-center gap-3">
          {user?.imageUrl && (
            <img src={user.imageUrl} alt="" className="w-10 h-10 rounded-full" referrerPolicy="no-referrer" />
          )}
          <div>
            <p className="text-sm font-medium text-ink">{user?.fullName || "User"}</p>
            <p className="text-xs text-ink-44">{user?.email}</p>
          </div>
        </div>
      </div>

      {/* Theme */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-3 flex items-center gap-2">
          {theme === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />} Appearance
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {(["light", "dark", "system"] as const).map(t => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={`px-3 py-2.5 rounded-xl text-xs font-medium capitalize transition ${
                theme === t
                  ? "bg-ink text-primary-foreground"
                  : "bg-surface-sunken text-ink-44 hover:text-ink dark:hover:text-primary-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* PIN Lock */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-2 flex items-center gap-2">
          <Lock className="w-4 h-4" /> PIN Lock
        </h3>
        <p className="text-xs text-ink-44 mb-3">
          Add a 4-digit PIN to lock your dashboard. Works offline.
        </p>
        <PinSetup />
      </div>

      {/* Currency */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-3 flex items-center gap-2">
          <Globe className="w-4 h-4" /> Currency
        </h3>
        <CustomSelect
          value={currency}
          onChange={(val) => saveCurrency(val)}
          options={CURRENCIES.map(c => ({ value: c.code, label: `${c.symbol} ${c.code} - ${c.name}` }))}
        />
        <div className="flex items-center justify-between mt-3">
          <p className="text-xs text-ink-44">
            {lastUpdated
              ? `Rates updated: ${new Date(lastUpdated).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`
              : "No rates fetched yet"}
          </p>
          <button
            onClick={async () => {
              setFetchingRates(true)
              try { await refreshRates() } finally { setFetchingRates(false) }
            }}
            disabled={fetchingRates || ratesLoading || !isOnline}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-sunken text-xs font-medium text-ink-64 hover:text-ink dark:hover:text-primary-foreground hover:bg-ink-06 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetchingRates ? "animate-spin" : ""}`} />
            {fetchingRates ? "Fetching…" : "Fetch latest rates"}
          </button>
        </div>
      </div>

      {/* Email Notifications */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-1 flex items-center gap-2">
          <Mail className="w-4 h-4" /> Email Notifications
        </h3>
        <p className="text-xs text-ink-44 mb-4">Choose which emails FinBoom sends you. You can opt back in any time.</p>
        <div className="space-y-1">
          {EMAIL_CHANNELS.map((channel) => {
            const enabled = emailPrefs?.[channel.key] ?? true
            const disabled = !emailPrefs || savingPref !== null
            return (
              <div key={channel.key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{channel.title}</p>
                  <p className="text-xs text-ink-44">{channel.description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Toggle ${channel.title}`}
                  disabled={disabled}
                  onClick={() => toggleEmailPref(channel.key)}
                  className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${
                    enabled ? "bg-gain" : "bg-ink-06"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-surface shadow-sm transition-transform ${
                      enabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            )
          })}
        </div>
        {prefsError && <p className="text-xs text-loss mt-2">{prefsError}</p>}
      </div>

      {/* Apps */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-3 flex items-center gap-2">
          <Smartphone className="w-4 h-4" /> Apps
        </h3>
        <p className="text-xs text-ink-44 mb-3">Same account and data on every device.</p>
        <a
          href={APP_DOWNLOAD_URL}
          className="block text-center px-4 py-2.5 rounded-xl bg-surface-sunken text-ink text-sm font-medium hover:bg-ink-06 transition"
        >
          Download for Android
        </a>
        <p className="text-xs text-ink-64 mt-4 mb-2">For your computer</p>
        <ul className="flex flex-wrap gap-2">
          {DESKTOP_DOWNLOADS.map((d) => (
            <li key={d.label}>
              <a href={d.url} className="inline-block px-3 py-2 rounded-xl bg-surface-sunken text-ink text-[13px] font-medium hover:bg-ink-06 transition">
                {d.label}
              </a>
            </li>
          ))}
        </ul>
      </div>

      {/* Export Data */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-3 flex items-center gap-2">
          <Download className="w-4 h-4" /> Export Data
        </h3>
        <p className="text-xs text-ink-44 mb-3">Download all your financial data</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => exportData("json")}
            disabled={exporting}
            className="px-4 py-2.5 rounded-xl bg-surface-sunken text-ink text-sm font-medium hover:bg-ink-06 transition disabled:opacity-50"
          >
            Export JSON
          </button>
          <button
            onClick={() => exportData("csv")}
            disabled={exporting}
            className="px-4 py-2.5 rounded-xl bg-surface-sunken text-ink text-sm font-medium hover:bg-ink-06 transition disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Sign Out */}
      <button
        onClick={() => signOut()}
        className="w-full py-3 rounded-xl bg-surface-sunken text-ink text-sm font-medium hover:bg-ink-06 transition flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        Sign Out
      </button>

      <CreatorCredit className="text-center text-xs text-ink-44" />

      {/* Danger Zone */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-semibold text-ink mb-2 flex items-center gap-2">
          <Trash2 className="w-4 h-4" /> Danger Zone
        </h3>
        <p className="text-xs text-ink-44 mb-3">
          Permanently delete your account and all data. This cannot be undone.
        </p>
        <button
          onClick={deleteAccount}
          className="liquid-glass-btn-destructive"
        >
          <Trash2 className="w-4 h-4" />
          Delete Account
        </button>
      </div>
    </div>
  )
}
