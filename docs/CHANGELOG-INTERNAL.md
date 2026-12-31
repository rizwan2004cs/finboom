# Internal changelog

Engineering detail for the team. The short, user-facing version is
`src/lib/changelog.ts` (shown at `/changelog`). Newest first.

## 2026-12-31 — branch `suggested-corrections`

- **Suggested corrections** (`lib/blog/corrections.ts`, `/blog/automation/outdated`): lists published articles that state an
  old rule and drafts a fix per passage. An editor edits and publishes them. Only changed blocks are written, tied to the
  revision that was read. Subscribers are not notified.

## 2026-12-31 — branch `article-sources`

- **Sources and update date on articles** (`lib/blog/article-sources.ts`): built from `facts.ts` when the page renders, so
  existing articles get them too. Hidden for expired facts and for articles that still state an old rule.

## 2026-12-31 — branch `blog-draft-approval`

- **Draft approval** (`lib/blog/drafts.ts`, `/blog/automation/draft`): generated articles are saved as one private Sanity
  draft (`awaitingReview`). Publishing repeats the fact check, then goes live and notifies subscribers. Publish is one
  transaction tied to the reviewed revision, so a double click cannot publish or email twice.
- **AI judge and fixer** (`lib/blog/judge.ts`): Groq compares each claim with the facts sheet, wrong sentences are rewritten
  and rechecked (3 rounds at most), and leftovers show as notes on the review page. It cannot publish or unblock anything.
  Measured on six old articles: 12 of 15 known mistakes caught, 1 complaint (correct) in 371 sentences of corrected ones.
- Removed the missing-day backfill and the "no new post" warning: both assumed daily unattended posts.

## 2026-12-31 — branch `close-cron-routes`

- Every `/api/cron/*` route now uses `lib/cron-auth.ts` and refuses all requests when `CRON_SECRET` is missing. Set the
  secret in Vercel before deploying this, or the scheduled jobs stop.

## 2026-12-31 — branch `weekly-article-scan`

- **Weekly article scan** (`/api/cron/article-scan`, `lib/blog/article-scan.ts`): Mondays 04:30 UTC, checks every
  published article against `lib/blog/facts.ts` and emails `ALERT_EMAIL` what is outdated. Never edits articles.
- **`lib/cron-auth.ts`**: closed when `CRON_SECRET` is missing. Used by the scan and `/api/cron/blog-post`, which was
  open to anyone without it.

## 2026-12-31 — branch `fix/website-data-safety`

- **Party amounts** (`lib/finance/money-field.ts`): converted display currency -> INR on save; an unedited settle
  prefill keeps its exact INR value.
- **Health**: form is keyed by profile, so Save can't update the previous profile's row.
- **Delete Account** uses `POST /api/account/delete` (all tables + Clerk user) instead of 7 client-side deletes.
- **SIP undo** (`lib/finance/sip-undo.ts`): DELETE refuses (409) when the linked expense predates the payment,
  i.e. it was reconciled, not created by Mark paid.

## 2026-12-27 — branch `feat/blog-theme-assistant-nav`

- **Assistant `navigate` action** (`src/lib/assistant/pages.ts`, `actions.ts`, `api/assistant/route.ts`,
  `assistant-chat.tsx`). Static page catalogue is the single source for the prompt vocabulary and the
  validator; unknown or external paths are dropped. Runs without a confirmation card and keeps the panel open.
  Pattern from Build Studio's Enzo `navigateTo`.
- **Theme toggle** (`src/lib/theme.ts`, `hooks/use-theme-preference.ts`, `components/theme-toggle.tsx`) in the
  dashboard top bar and blog headers; Settings now shares the same store (`useSyncExternalStore`).
- **Blog pagination** (`src/lib/blog/listing.ts`): 12 per page, URL-driven (`?page=`), search/category kept.
- **Blog article column**: prose, images, diagrams, callouts share one 720px measure (DESIGN.md updated).
- **Modals**: submit buttons were `bg-ink/[0.12]` (looked disabled); now `bg-ink`. Loader mark uses
  `text-primary-foreground` (was hard-coded white on a near-white dark-mode ink).
- **Blog automation reliability**: second cron `30 14 * * *` on `/api/cron/blog-post` (the 12h guard in
  `runBlogAutomation` makes it a no-op after a good morning run); one JSON log line per run
  (`event: blog_cron`); admin page warns when the newest auto post is >36h old (`lib/blog/health.ts`).
  Cause of the missed 26 Dec 2026 post is unknown: no logs were retained.
- **Clutter pass** (impeccable critique): one category/date mono line, text tabs for categories that keep `q`,
  removed Latest pill / placeholder watermark / duplicate Home + back links / permanent progress track,
  related posts as ruled rows, 44px pager targets, numbered-list renderer (silences 9 portabletext warnings).

## 2026-12-14

- **Parties overdue bug**: `outstandingByEntry` applied an unlinked repayment to later-dated entries, leaving
  older entries overdue. Repayments now settle only entries dated on or before them (PR #1).

## Known issues / follow-ups

- Dashboard blog detail (`dashboard/blog/[slug]`) still duplicates the public article structure.
- Investment prices have shown the same total since Aug 2026; price refresh needs investigation.
- Re-check contrast of the saffron "New Post" and link colours on white, and the `ul.border-l` TOC rail padding
  (flagged by the live detector).
