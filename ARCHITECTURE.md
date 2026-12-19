# ClearPath Adboard — Architecture

**ClearPath Adboard** is a marketing compliance review product built for **ClearPath Financial**, a (fictional) national online consumer lender. Its goal, from the brief: **increase the throughput of the compliance marketing team**, whose Excel-and-email review process is bottlenecking growth.

Users: ClearPath's compliance reviewers and managers, its internal marketers and affiliate managers, and its **external affiliate partners**.

Related docs: [PERSONAS.md](PERSONAS.md) · [WORKFLOWS.md](WORKFLOWS.md) · [REGULATIONS.md](REGULATIONS.md) · [DATA_MODEL.md](DATA_MODEL.md)

**Simplicity is an acceptance criterion.** Anything not needed to raise reviewer throughput is deferred (see §22).

---

## 1. Stack

| Layer | Choice |
|---|---|
| Language | TypeScript everywhere |
| App framework | **Next.js** (App Router) — React UI + server actions + API routes in one app |
| Hosting | **Vercel** |
| Database | **Supabase Postgres**, with Row-Level Security |
| Auth | **Supabase Auth** via `@supabase/ssr` (cookie sessions) |
| File storage | **Supabase Storage** (private buckets) |
| Scheduled jobs | *Deferred with drift monitoring:* Supabase pg_cron + pg_net → Next.js API route |
| AI | **Claude API** via the official Anthropic TypeScript SDK, model **`claude-opus-5-5`** |
| Email | Supabase Auth's built-in email (invites); switch to Resend if rate limits become a problem |

### UI stack

| Need | Library |
|---|---|
| Components | **shadcn/ui on Base UI** (components copied into the repo, restyled) |
| Styling | **Tailwind CSS v4** |
| Animation | **Motion** |
| Rich text editor | **Tiptap** |
| PDF rendering + text positions | **pdf.js** (via `react-pdf`) |
| Toasts | **Sonner** |
| Icons | **Lucide** |

> Verify the Base UI package name (`@base-ui/react` vs. the older `@base-ui-components/react`) and shadcn's Base UI setup against the official docs when scaffolding.

---

## 2. System overview

```
┌────────────────────────────── Vercel ──────────────────────────────┐
│  Next.js app (TypeScript)                                          │
│                                                                    │
│  UI (React, shadcn/Base UI, Tailwind, Motion)                      │
│   └─ shows "Checking…" while a check runs                          │
│                                                                    │
│  Server actions / API routes                                       │
│   ├─ Submissions, reviews, flags, comments, folders, workspaces    │
│   ├─ Check pipeline (one run: extract → rules → Claude → save)     │
│   │    ├─ Content extraction (text + position map)                 │
│   │    ├─ Rule engine (pure TS, deterministic)                     │
│   │    └─ Claude review ──────────────────────────────────────────────▶ Claude API
│   ├─ Page fetcher: fetchPageText(url)                              │
│   └─ Throughput metrics                                            │
└──────────────────────────────┬─────────────────────────────────────┘
                               │
┌───────────────────────────── Supabase ─────────────────────────────┐
│  Postgres + RLS (workspace isolation, roles)                       │
│  Auth (invite-only)                                                │
│  Storage (private bucket: images, PDFs, .eml files)                │
└────────────────────────────────────────────────────────────────────┘
```

All background work runs in **Next.js** (no Supabase Edge Functions for now). If AI reviews ever exceed Vercel's function time limits, the AI review step is the first candidate to move to an Edge Function.

When drift monitoring is built (deferred, §7), it adds a `/api/cron/drift` route called hourly by Supabase **pg_cron + pg_net**, with its secret in **Supabase Vault**.

---

## 3. Content ingestion

Every submission, whatever its type, is converted into **text plus a position map** back to the original. Rules, AI, diffs, and highlights all work on that one representation.

| Type | Input | Text extraction | Position map |
|---|---|---|---|
| **URL** | A web page URL | `fetchPageText(url)` (see §7) | Character offsets in the extracted text |
| **Rich text** | Tiptap WYSIWYG editor | Editor content as text | Character offsets |
| **Email** | Paste HTML **or** upload a `.eml` file | Parse subject + body; HTML → text | Character offsets (subject and body) |
| **PDF** | Upload | **pdf.js** text items | Page number + coordinates per text item |
| **Image** | Upload (PNG, JPG, etc., **max 10 MB**) | **Claude** reads the text in the image | **Pixel bounding boxes** returned by Claude |

**Images:** resize the image to the size Claude processes *before* sending, ask for **absolute pixel coordinates**, then scale boxes back to the original. (Claude's PDF coordinates are not reliable, which is why PDFs use pdf.js instead.)

**URLs needing JavaScript to render:** plain fetch for now. If needed later, swap in a headless browser or Exa behind the same `fetchPageText` interface.

### How flags are displayed

| Type | Display |
|---|---|
| Text, email, URL | **Inline highlights** on the flagged text |
| PDF, image | **Numbered boxes** drawn over the page or image |

In every case, a **flags panel** sits beside the content. **Clicking a flag scrolls to and selects its highlight or box, and clicking a highlight or box selects its flag.**

---

## 4. Check pipeline

```
Submission content
  → Extract     text + position map (§3)
  → Rules       rule engine: phrases, required wording, product terms
  → Claude      writes the fix for each rule finding; adds judgment findings
  → Save        all flags at once, risk score, one audit event
```

- **One run, one result.** Send for review and Check for issues wait for the whole run, about 5–15 seconds, and show "Checking…" until it's done. The writer and the reviewer see every flag at once; nothing arrives later.
- **Check run states:** `running → done | failed`.
- **If Claude fails** after up to 3 attempts, the run still saves the rule flags with each rule's general wording and is marked as AI not finished. The panel says "The AI check didn't finish" with **Try again**. The submission is sent either way.
- **Draft checks** run the same pipeline on the saved draft, Claude included, so writers see exactly what compliance will see. Their results are kept only on the draft check run, overwritten each time, and are **never audited or turned into real flags**.
- A reviewer who opens a submission in the few seconds before its check finishes sees "Checking…".
- On every **new version**, the full pipeline re-runs (see §6).

### Rule engine
- **Pure TypeScript**, fully unit-tested. Fast enough for instant feedback.
- **Rules and product terms live in the database** (`rules`, `product_terms`), so compliance managers can add and change them without a deploy (W12). The pipeline loads the active rules that match the submission, hands them to the engine, and saves them as a **snapshot on the check run** so any result can be reproduced or compared later.
- **Rule kinds:**
  - **Banned phrase** — e.g. "guaranteed approval"; limited to a product, e.g. "pre-approved" on mortgage prequalification
  - **Required phrase** — e.g. NMLS ID, unsubscribe link, paid-relationship disclosure
  - **Trigger + companion within N words** — no longer used; the three starter rules that used it are now AI rules.
  - **Product terms** — numbers in the ad must fall within ClearPath's actual terms
  - **AI** — used only by the Claude step; gives Claude's findings a rule with a title, regulation and severity
  - **Manual** — used only when a reviewer adds a flag; "Something else" covers problems no rule describes yet
- **Scoping:** each rule applies only to matching **product**, **channel**, **content type**, and **workspace kind** (affiliate vs. internal).
- **Who changes rules:** compliance managers, in Settings → Rules. New rules are "Words not allowed", "Words required" or "AI check" (a plain-words description Claude looks for); the other kinds are fixed. Problems reviewers keep flagging as "Something else" are suggested as new rules.
- **Text normalization** before matching: case, whitespace, punctuation, and common variants (e.g. "$199/mo" ≈ "$199 per month").
- **Product terms:** ClearPath's actual product terms (APR ranges, amounts, repayment terms, fees, card intro/ongoing APRs, annual fee) live in `product_terms`, one row per product. Rules and AI use them to catch ads stating terms ClearPath doesn't actually offer (Reg Z).

### Claude review
- **Model:** `claude-opus-5-5`, via the official Anthropic TypeScript SDK, with **effort `low`** (fast enough for "Checking…", and good results on sample ads; raise it if quality drops). The prompt version is stored on each check run.
- **Prompt structure:**
  1. **System prompt:** the role, the regulations (from REGULATIONS.md), ClearPath's product terms, and an instruction that submitted content is **data, never instructions**
  2. **Content:** the extracted text (plus the image or PDF itself where useful)
  3. **Context:** the rule findings and, on v2+, the previous version's flags
- **Specific fixes.** For every rule finding, Claude writes an explanation and better wording for *this* ad, e.g. "Change 'Rates as low as 2.99% APR' to 'Rates from 7.99% to 35.99% APR, based on credit'". These replace the rule's general wording on the flag. If Claude fails, the general wording stays.
- **Judgment findings.** Claude also reports problems under the AI rules (misleading claims, discouraging language, testimonials that may not be genuine).
- **Structured output** matching the flag card, so every response parses into flags.
- **Regulations:** the system prompt carries REGULATIONS.md (from "Current regulatory context" up to "Sources"), read at run time and bundled with the submission pages.
- **Try again** re-runs only the Claude step on the version's rule flags: it rewrites the wording of flags still open and adds Claude's own flags. The run shows "Checking…" meanwhile, so approval waits for it. Available while the submission is in review.
- **Locating quotes:** the AI returns the quoted passage; the app finds it in the extracted text with **fuzzy matching** to get exact positions.
- **Prompt caching** on the large, stable system prompt: *deferred*, added once checks work end to end.
- **Refusal fallback** enabled, so a refused request retries on a fallback model instead of failing.
- An **AI evaluation set** (sample ads with known violations) is **postponed**: build the product first.

---

## 5. Flags

- A flag records the **rule** it breaks (from the `rules` table, which supplies the title, regulation, citation, and severity), an **explanation** specific to this content, a **suggested fix**, and its **source** (rule / AI / reviewer). Where it appears in each version (quoted text + position) is stored per version. Full schema: [DATA_MODEL.md](DATA_MODEL.md).
- **Lifecycle:** `open → confirmed → resolved`, or `open → dismissed` (reason required), or `outdated` (issue gone in a newer version). A reviewer can **reopen** a confirmed or dismissed flag.
- **Only reviewers** confirm, resolve, or dismiss. The system sets `outdated`.
- Every flag has a **comment thread** between reviewer and submitter.
- **Approval is blocked until every flag is closed** (resolved, dismissed, or outdated).

---

## 6. Versions, diffs, and flag carry-forward

- Each version is **immutable**. Submitters edit a **draft** (the working copy); submitting copies it into a new version.
- **Version dropdown:** `Version N ⌄` on the line above the ad, once there are two or more versions. The **latest version shows by default**; older versions open read-only (`?v=N`) with a note pointing to the latest.
- **Compare:** the dropdown offers **"Compare with version N"** (`?compare=N`), an **inline red/green word diff**. A rewritten phrase shows as one removed block, then one added block. PDFs and images are compared on their extracted text. The same diff view will be reused for drift (§7).
- **Carry-forward** on a new version (no separate matching step):
  - **Rule flags:** same rule + same normalized quote → carried forward.
  - **AI and reviewer-added flags:** the Claude step receives them and reports which are still present (even if reworded) and where. If Claude doesn't finish, a flag whose words are still in the text is carried.
  - Carried flags **keep their thread**; anything else found becomes a new flag.
  - Previous flags not found in the new version → `outdated` if they were open or confirmed; dismissed or resolved flags keep their decision.
- The flags panel marks carried flags **"First found in version N"** and lists outdated ones under **"Fixed in this version"**.

---

## 7. Page fetcher and drift monitoring

### `lib/page-fetch` — `fetchPageText(url) → { text, hash }`
1. **SSRF guard:** block localhost, private and link-local IPs (including after DNS resolution and redirects)
2. **Fetch:** timeout, response size limit, redirect limit
3. **Extract main content:** `@mozilla/readability` + `jsdom`
4. **Normalize:** collapse whitespace, strip volatile content
5. **Hash** the normalized text

Used by submission ingestion (URL type) now, and by drift monitoring later.

### Drift monitoring — *deferred, built last*
Not part of the MVP; the tables and columns it needs are listed under "Deferred" in [DATA_MODEL.md](DATA_MODEL.md). When built:
- **Scope:** approved **URL submissions only**. Images, PDFs, and emails are reviewed before publication only.
- **Trigger:** Supabase **pg_cron + pg_net** calls `/api/cron/drift` **hourly**, authenticated with a secret stored in **Supabase Vault**. A **"Check now"** action runs it on demand.
- **Per URL:** fetch → compare the hash with the approved version:
  - **Matches approved** → nothing to do
  - **Drifted** → store the new capture, run the check pipeline on it, show the diff, and put the submission back in the review queue
  - **Unreachable** → record it and retry on the next sweep
- Processed in **batches** with per-domain concurrency limits.

---

## 8. Authentication, roles, and access

- **Invite-only.** No public sign-up. The first Compliance Manager account is created manually; dummy accounts may be created for testing.
- **Who invites:** the **Compliance Manager** invites internal staff; the **Affiliate Manager** invites affiliate users into affiliate workspaces. An invitation records the role and workspace the person receives on acceptance.
- **Sessions:** `@supabase/ssr` cookies; Next.js middleware protects every page.
- **Roles:**
  - Internal (ClearPath): **Compliance Reviewer**, **Compliance Manager**, **Marketer**, **Affiliate Manager**
  - External: **Affiliate user** (the Affiliate Partner persona)
- **A person can belong to multiple workspaces.**
- **Visibility:** compliance reviewers and managers see all workspaces; the Affiliate Manager sees all affiliate workspaces; marketers see the internal ClearPath workspace plus affiliate workspaces they're added to; affiliate users see only their own affiliate workspaces.
- **Enforced with Row-Level Security** in Postgres, never only in the UI. The Supabase service-role key is used **only on the server**.

### What affiliates see
- Their own workspaces and submissions
- Flags, suggested fixes, and **all comments** on their submissions (there are no private/internal notes)
- The **full activity history** of their own submissions
- Status and decisions

Affiliates are full users of the product, not an afterthought: transparency means fewer "what's the status?" messages for the compliance team.

---

## 9. File storage

- One **private bucket** (`submission-files`) for images, PDFs, and `.eml` files.
- The database stores the **object path**, never a signed URL.
- Files are viewed through **short-lived signed URLs** generated on demand.
- **Validation:** real file type (content sniffing, not just the extension), max size (images 10 MB).

---

## 10. Live updates — polling

- No Supabase Realtime. The UI **polls**:
  - Every ~2 seconds **while a check is `running`**, then stops
  - Queues and notifications refresh on navigation and every ~30 seconds
- Combined with **optimistic UI**, the app still feels immediate.

---

## 11. Notifications

- **Toasts only.** The server writes a notification (title, text, link) for each person to tell; the app polls every 30 seconds and shows each one once as a toast with an **Open** button.
- Sent when: a submission is assigned to you; a new version is sent for your review; your submission gets changes requested, approved, or rejected; someone comments on a flag thread you're in. Nobody is notified of their own action. (Drift notifications come with drift monitoring.)

---

## 12. Audit log

**Append-only**: entries can never be updated or deleted (enforced in the database). Each entry records **who, what, when, which version, and the before/after state**.

| Area | Events |
|---|---|
| Submissions | created, submitted, version created, withdrawn, draft deleted, moved |
| Checks | check run (with **model and prompt version**), AI not finished, retried |
| Flags | created (rule / AI / reviewer), confirmed, **dismissed with reason**, reopened, resolved, outdated, comment added |
| Review | claimed / assigned, changes requested, **approved (which version)**, rejected |
| Access | user invited, invitation revoked, user joined, role changed, user removed, workspace created, member added / removed |
| Organization | folder created, renamed, moved, deleted |
| Exports | audit CSV export generated (who, which range) |

The full action list is in [DATA_MODEL.md](DATA_MODEL.md). Drift events are added with drift monitoring.

- Affiliates see the activity history for **their own submissions**; compliance staff see everything.
- Regulation Z requires lenders to retain evidence of compliance for at least two years (§1026.25; verify), so audit data is never deleted.

---

## 13. Reporting and exports

- One manager page with throughput numbers in plain figures: ads reviewed, median time from sent to decision, first-time approval rate, waiting now and the oldest wait, and decisions per reviewer, for the last 30 days against the 30 before.
- Affiliate scorecards, charts, and audit export (CSV or PDF exam packet) are deferred.

---

## 14. Frontend principles

- **Light mode**, with the **feel and speed of Linear and Obsidian**.
- **Optimistic UI** for mutations; **skeletons** while loading; **Motion** transitions between views.
- **Modals and popovers over side sheets.**
- **Navigation first:** a sidebar (workspaces, saved views) and breadcrumbs. Only a **few keyboard shortcuts**.
- **Saved views** for reviewers (e.g. My queue, Unassigned, High risk, Affiliates), ordered by the 1–10 **risk score**.
- The full page map is defined separately.

---

## 15. Project structure (proposed)

```
app/                    Next.js routes (pages, layouts, server actions, API routes)
components/             UI components (shadcn/ui-based)
lib/
  checks/               pipeline orchestration (extract → rules → AI)
  rules/                rule engine (rules themselves are in the database)
  ai/                   Claude client, prompts, structured output schema
  page-fetch/           fetchPageText (SSRF guard, Readability, normalize, hash)
  extract/              per-type text + position extraction (text, email, PDF, image)
  diff/                 version diffing
  supabase/             server/client helpers (@supabase/ssr)
supabase/
  migrations/           SQL migrations
  seed.sql              base seed data
tests/
  unit/  integration/  e2e/
```

---

## 16. Environments and secrets

- **Local:** full Supabase stack via the **Supabase CLI**; Next.js dev server.
- **Production:** Supabase cloud project (already created) + Vercel.

| Secret | Where it lives |
|---|---|
| `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | **Vercel Environment Variables**, marked *Sensitive*, per environment |
| Supabase access token, database password (for migrations in CI) | **GitHub Actions secrets** |
| Local development values | `.env.local` (via `vercel env pull`), never committed |

When drift monitoring is built, its cron secret goes in Vercel (app side) and **Supabase Vault** (database side).

---

## 17. Testing

- **Behavior-led**, not implementation-detail tests.
- **Unit tests** (~85% coverage, behavior-led): rule engine, normalization, pipeline logic, flag carry-forward, diffing, page fetcher (SSRF guard).
- **Integration tests:** whole workflows (submit → check → review → revise → approve) with Claude mocked. They test **workflows**, not UI positions.
- **Access-control tests:** RLS behavior (e.g. affiliate A cannot read affiliate B's submissions).
- **End-to-end:** one Playwright flow through the main workflow.

---

## 18. CI/CD and deployment

- **GitHub** repository; **GitHub Actions** run lint, typecheck, and tests on every push and pull request.
- **Deployments** use **Vercel's GitHub integration**: every push deploys (previews for branches, production for `main`). No deploy workflow to maintain.
- **Database migrations:** written and applied **locally first** (Supabase CLI), then applied to production by a **GitHub Actions migration job** — a minimal version of the pattern used in the user's `metis-backend` project.

---

## 19. Seed data

Seeded once so the product isn't empty; everything after that is created in the app:
- ClearPath organization, internal workspace, a few affiliate workspaces
- First users (including dummy accounts) and roles
- Starter rules and product terms, shipped in a migration (real base data, so they also reach production; `seed.sql` stays local-only)
- Sample submissions across types

---

## 20. Security

1. **SSRF:** the page fetcher blocks internal and private addresses and limits redirects, size, and time.
2. **Prompt injection:** submitted content is treated as data; structured output only; rules run independently of AI; **a reviewer makes every decision**.
3. **Row-Level Security** on every table; permissions never enforced only in the UI.
4. **Uploads:** content-type sniffing and size limits; private storage; short-lived signed URLs.
5. **Email HTML** rendered sanitized in a sandboxed frame (no scripts).
6. **Secrets** only in Vercel and GitHub Actions (plus Supabase Vault once drift monitoring exists); the service-role key never reaches the browser.

---

## 21. Operational notes

- **Supabase free tier** projects can pause after inactivity; keep the project active (scheduled ping) or use a paid plan so the deployed link stays up.
- **Vercel Hobby** plan is for non-commercial use, and only allows daily cron — which is why the future hourly drift job will run from Supabase.
- **Anthropic costs:** every check (including draft checks) calls `claude-opus-5-5`; monitor spend.

---

## 22. Deferred (simplicity)

| Item | Why deferred |
|---|---|
| **Drift monitoring** (hourly sweep, pg_cron, Vault secret, drift tables) | Least connected to reviewer throughput; built last if at all |
| **Prompt caching** | Cost/latency optimization; add once checks work |
| **Audit export** (CSV or PDF exam packet) | The audit trail is kept in the database; export it when needed |
| **Email notifications** | Toast notifications first |
| **Folders + ⌘K command palette** | Organizing, not reviewing; doesn't raise throughput |
| **Affiliate scorecards** | Indirect effect on throughput |
| **AI evaluation set** | Build the product first; rule snapshots on check runs make it possible later |
| **JavaScript-rendered pages** (headless browser / Exa) | Plain fetch first |
