# ClearPath Adboard — Build Plan

The order the product gets built in, and the screens it ends up with. Each step ends in something that works end to end, so whatever has shipped when time runs out is still a working product.

Related docs: [PERSONAS.md](PERSONAS.md) · [WORKFLOWS.md](WORKFLOWS.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [DATA_MODEL.md](DATA_MODEL.md) · [REGULATIONS.md](REGULATIONS.md)

---

## Page map

| Route | Screen | Who |
|---|---|---|
| `/login` | Email + password sign-in | Everyone |
| `/auth/invite` | Accept an invite and set a password (the invite email's link lands here) | New users |
| `/` | Redirects to your home page by role | Everyone |
| `/queue?view=self\|unassigned\|high-risk\|affiliates` | Review queue ordered by risk score; claim / assign | Compliance reviewer, compliance manager |
| `/workspace/[workspaceId]` | Submissions list | Marketer, affiliate user, anyone browsing |
| `/submissions/[submissionId]` | Header (title, status, actions); `Version N ⌄` with Compare above the content; content on the left (highlights or numbered boxes); flags + threads on the right; Activity tab. **Draft mode** for submitters (edit, Check, Submit), **review mode** for reviewers (confirm, dismiss, add flag, request changes, approve, reject). | Everyone |
| `/dashboard` | Throughput numbers for the last 30 days | Compliance manager |
| `/settings` | One light page: members + roles, invite form, pending invites (revoke), create workspace / add member. A **Rules** tab (rules + product terms, W12) for compliance managers. Each role sees only what it can manage. | Compliance manager, affiliate manager |

- **Modals:** new submission (type, product, channel → opens the draft), invite user, dismiss reason, request changes.
- **Popovers:** version dropdown.
- **Toasts:** notifications, each with an Open button.
- **App shell:** left sidebar with workspaces, saved views (compliance only), role-based links (Dashboard, Settings), and account at the bottom.
- **Home by role:** reviewer / manager → `/queue`; marketer → internal workspace; affiliate user → their workspace; affiliate manager → `/settings`.

Settings stays deliberately minimal; it isn't the focus.

---

## Build steps

| # | Step | Done when | Status |
|---|---|---|---|
| 1 | **Foundation** | Next.js app, UI stack, Supabase helpers, CI; local database with all tables, RLS, storage, seed, pgTAP tests | ✅ Done |
| 2 | **Auth + app shell** | Sign in, accept invite, sidebar, home by role, light `/settings` (invite by copyable link, add existing users to a workspace, members), typed Supabase clients. **First deploy to Vercel** with the cloud database migrated and evaluator logins created. | ✅ Done — live at https://adboard-self.vercel.app |
| 3 | **Submit (rich text only)** | New-submission modal, Tiptap draft editor with autosave, Submit → v1 → In Review | ✅ Done |
| 4 | **Rule engine + check pipeline** | `rules` + `product_terms` tables with a starter set (migration), rule engine, rules snapshot on each check, flags panel with highlights, risk score refreshed | ✅ Done |
| 5 | **Review** | Queue views, claim / assign, confirm / dismiss / add flag, comment threads, request changes / approve / reject, activity history | ✅ Done |
| 6 | **Rules tab** | Compliance managers add, edit, and switch off rules and edit product terms in `/settings`; changes audited. **Suggested rules:** the Rules tab lists repeated "Something else" flags so a manager can turn one into a rule. | ✅ Done |
| 7 | **Claude in the pipeline** | Claude step between rules and save: a specific fix for each rule finding, plus findings for the AI rules; retries, "AI check didn't finish" with Try again; `check_runs` loses `stage` and gains `ai_status` (migration). The three "needs wording nearby" starter rules become AI rules written in plain words, and compliance managers can add their own AI rules in the Rules tab. | ✅ Done |
| 8 | **Revise** | Version dropdown (`?v=N`), Compare word diff (`?compare=N`), carry-forward (rule flags by rule and words; Claude judges AI and reviewer flags), outdated flags under "Fixed in this version", back to the same reviewer | ✅ Done |
| 9 | **Other content types** | URL (page fetcher), email (HTML / `.eml`), PDF, image | |
| 10 | **Folders + ⌘K** | Dropped; doesn't raise review throughput | Dropped |
| 11 | **Throughput + notifications** | A small manager view at `/dashboard` (reviewed, median time to decision, first-time approval rate, waiting now, per-reviewer table; last 30 days against the 30 before). Toast notifications: the server writes `notifications` rows (title, text, link), the app polls every 30 seconds and shows each one once as a toast with an Open button (migration). | |
| 12 | **Polish** | Playwright E2E for the main workflow, final pass | |

Rich text goes first so the full review loop works early on the simplest input; the other content types plug into a pipeline that already works.

---

## Step 2 decisions

- **Invites are a copyable link for now.** Supabase's built-in email only reaches members of our own Supabase organization (2 emails / hour), so the server generates the invite link and the inviter sends it themselves. Real email (Resend as custom SMTP) can be added later without changing the flow.
- **Forgot password is deferred.** When it's built: Supabase's built-in password recovery, plus a manager-generated recovery link (same email limit as invites).
- **Existing users** are added to another workspace from Settings (pick a person), not re-invited.
- **Evaluator logins:** the deployed URL ships with **one email + password login per role** (compliance manager, compliance reviewer, marketer, affiliate manager, affiliate user), so reviewers of the product can try every persona. The affiliate user belongs to one affiliate workspace. Because `seed.sql` never runs in production, the same script also creates the base data there: the internal ClearPath Financial workspace (the app can only create affiliate workspaces) and one affiliate workspace. They're created in the production project by a script whose passwords are typed in at run time, never committed.
- **Migrations to the cloud database:** `supabase link` + `supabase db push` by hand for the first deploy (the developer types the database password). A GitHub Actions job can follow the `metis-backend` pattern: `supabase/setup-cli`, `SUPABASE_ACCESS_TOKEN` and DB password as secrets, project ID as a variable, a GitHub environment for production. (In `metis-backend` that pattern deploys edge functions; its migrations are pushed by hand.)
- **Vercel previews** use the same single Supabase project as production.
- **Production logins and base data** come from `scripts/bootstrap-production.mts` (run once by the developer: `node --env-file=.env.production.local scripts/bootstrap-production.mts`). It asks for each role's email and a password at run time, and is safe to re-run.

## Design

`design/` is the final design: `DESIGN.md` (with a "Build review changes" section that wins over the mockups), `tokens.css`, and mockups in `design/screens/`. Step 2 starts by replacing the theme in `app/globals.css` with `tokens.css` and switching the font to Geist.

Review loop (from the design, supported by the database): **Start next review** calls `start_next_review()` (your assigned work first, then the next unassigned item; overdue over 2 days, then risk, then age); confirm or dismiss moves to the next flag; decisions open the next item; `start_next_review(p_skip)` leaves out submissions whose decision is still waiting on Undo; **Undo holds an action for 6 seconds before saving it**. Reviewers can reopen dismissed or confirmed flags; a rejection needs a reason.

## Notes for later steps

- **Server-only writes.** Signed-in users can't write `check_runs`, `audit_events`, `notifications`, or a version's `extracted_text` / `position_map`. The Next.js server writes these with the service role key.
- **Risk score.** Severity lives in `rules`; the server calls `refresh_risk_score(submission_id)` after a check writes flags and after any flag status change.
- **Files:** the `submission-files` bucket caps uploads at 25 MB; tighter per-type limits (images ≤ 10 MB) are checked in the app. When building submit, the **server** copies the draft file into the version folder and confirms it exists before the version is created.
- **Approval** is blocked by the database while flags are open / confirmed or a check on the version is running. A failed check doesn't block.
- **Product and channel** can only change in draft or changes requested; content type never changes.
- **Invite acceptance** lives under `/auth/` so it's reachable before sign-in. The database creates the profile and membership when the invited user confirms.
- **Cloud auth settings:** `supabase/config.jsonc` only configures the local stack; don't `supabase config push` it to the cloud (it would copy local-only settings such as email confirmations off). The cloud project has sign-ups off, minimum password length 12, link expiry 86400 seconds (24 hours), site URL `https://adboard-self.vercel.app`, and redirect URLs for production and `adboard-*-donpham7.vercel.app` previews. Change these one at a time with a config file that declares only those settings.
- **Deploys:** Vercel builds every push (`main` → production, other branches → previews). Push migrations with `supabase db push --remote` **before** pushing code that needs them.
- **Never push `seed.sql` to the cloud project** (no `--include-seed`): its test accounts use a password that's in this public repo.
- **Local ports:** this project's Supabase runs on 54421–54424 (another local stack holds the defaults). Take `.env.local` values from `supabase status`.
- **Env var name:** the app uses `NEXT_PUBLIC_SUPABASE_ANON_KEY`; Supabase's newer guide calls it `..._PUBLISHABLE_KEY`. Renaming touches `lib/supabase/env.ts` and `.env.example`.
