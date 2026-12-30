// Public "what's new": short, user-facing lines only. Engineering detail lives
// in docs/CHANGELOG-INTERNAL.md. Newest first; add a line when you ship.

export type ChangelogKind = "new" | "improved" | "fixed"
export type ChangelogEntry = { date: string; kind: ChangelogKind; text: string }

export const CHANGELOG: ChangelogEntry[] = [
  { date: "2026-12-31", kind: "fixed", text: "Party amounts typed in dollars or other currencies now save with the right value." },
  { date: "2026-12-31", kind: "fixed", text: "The Health page keeps each profile’s details separate when you switch profiles." },
  { date: "2026-12-31", kind: "fixed", text: "Undoing a paid SIP never deletes an expense you added yourself." },
  { date: "2026-12-31", kind: "fixed", text: "Delete Account now removes all of your data and your login." },
  { date: "2026-12-30", kind: "new", text: "FinBoom for Windows, Mac and Linux: download it from the home page or Settings." },
  { date: "2026-12-30", kind: "new", text: "FinBoom for Android: download the app from the home page or Settings." },
  { date: "2026-12-30", kind: "improved", text: "Ask FinBoom answers much faster, and switches over by itself when one AI service is busy." },
  { date: "2026-12-30", kind: "new", text: "Blog articles have a section marker on the right edge: tap it to jump to any part." },
  { date: "2026-12-27", kind: "new", text: "Ask FinBoom can now open any page: say “open parties” or “take me to goals”." },
  { date: "2026-12-27", kind: "new", text: "Light and dark theme switch in the top bar, on the dashboard and the blog." },
  { date: "2026-12-27", kind: "new", text: "The blog is now paginated, 12 posts a page, and keeps your search and category." },
  { date: "2026-12-27", kind: "improved", text: "Blog articles read in one clean column, with images and diagrams lined up to the text." },
  { date: "2026-12-27", kind: "improved", text: "Quieter blog and article layout: one category style and simpler navigation." },
  { date: "2026-12-27", kind: "fixed", text: "Save and Add buttons in forms looked disabled in light and dark; they are now clearly active." },
  { date: "2026-12-27", kind: "fixed", text: "The loading logo is readable in dark mode." },
  { date: "2026-12-27", kind: "fixed", text: "A missed daily blog post is now retried the same day." },
  { date: "2026-12-14", kind: "fixed", text: "Parties: a repayment no longer leaves an older entry wrongly marked overdue." },
]

export function groupByDate(entries: ChangelogEntry[]): { date: string; entries: ChangelogEntry[] }[] {
  const groups: { date: string; entries: ChangelogEntry[] }[] = []
  for (const e of entries) {
    const last = groups[groups.length - 1]
    if (last && last.date === e.date) last.entries.push(e)
    else groups.push({ date: e.date, entries: [e] })
  }
  return groups
}
