# ClearPath Adboard — Design Brief

A brief for designing the look and feel of ClearPath Adboard. It covers what the product does, who uses it, every screen, and the constraints. Visual taste is deliberately left open; that's what this brief is for.

---

## 1. The product in one paragraph

**ClearPath Financial** (a fictional national online lender: personal loans, credit cards, mortgage prequalification) has to get every marketing asset approved by its compliance team before it goes out. Today that runs on Excel and email, and it's bottlenecking growth. **ClearPath Adboard** is the web app that replaces it. Marketers and affiliate partners submit ads; the app checks them automatically against lending regulations (fixed rules first, then AI) and flags problems; compliance reviewers work a queue, decide on each flag, and approve, reject, or send it back. **The single goal is reviewer throughput**: more assets reviewed, correctly, per reviewer per day.

## 2. Who uses it

| Persona | What they do here | Time spent | Home screen |
|---|---|---|---|
| **Compliance reviewer** (primary user) | Works the queue: reads the ad, confirms or dismisses each flag, discusses in threads, approves / requests changes / rejects | All day, every day | Review queue |
| **Compliance manager** | Everything a reviewer does, plus assigns work, watches backlog and turnaround, exports the audit trail, invites internal staff | Daily | Review queue / dashboard |
| **Marketer** (internal) | Creates ads, checks them before submitting, fixes flagged issues, resubmits | A few times a week | Internal workspace |
| **Affiliate manager** (internal) | Owns the affiliate partners: creates their workspaces, invites their users, watches their compliance scorecards | Weekly | Scorecards |
| **Affiliate user** (external partner, e.g. a comparison site) | Same as a marketer, but only sees their own workspace. A full user, not a guest. | Occasionally | Their workspace |

Design implication: the reviewer is a power user who lives in the app; marketers and affiliates are occasional users who need the submit-and-fix path to be obvious without training.

## 3. Core concepts the UI has to express

- **Workspace** — the access boundary: one internal ClearPath workspace plus one per affiliate partner.
- **Folder** — optional, nestable, inside a workspace (file-explorer style tree).
- **Submission** — one marketing asset. Content types: **rich text**, **URL** (a web page), **email** (HTML or `.eml`), **PDF**, **image**.
- **Draft → versions** — submitters edit a draft; each submit creates an immutable version (v1, v2…).
- **Flag** — one compliance issue: the rule it breaks (title, regulation, citation, severity), an explanation, a suggested fix, where it appears in the content, and a comment thread. Source: rule, AI, or added manually by a reviewer.
- **Risk score** — 1–10 per submission, from its open flags; orders the queue.
- **Audit log** — append-only history of everything; also shown as an activity feed per submission.

### States to design for

| Thing | States |
|---|---|
| Submission status | Draft · In review · Changes requested · Approved · Rejected · Withdrawn |
| Flag status | Open · Confirmed · Resolved · Dismissed (reason required) · Outdated (system: issue gone in a newer version) |
| Flag severity | High · Medium · Low |
| Flag source | Rule · AI · Manual |
| Automated check | Pending · Running · Done · Failed (AI retries up to 3 times; reviewers can proceed on rule flags if AI fails) |
| Risk score | 1–10 |

Key rules the UI must make visible: **Approve is blocked until every flag is closed** (and while a check is still running). **Request changes needs at least one confirmed flag.** Only compliance staff change flag status. Affiliates see all flags, threads and history on their own submissions — there are no private notes.

## 4. Screens (feature set)

| Route | Screen | Key contents and actions |
|---|---|---|
| `/login` | Sign in | Email + password. Invite-only; no sign-up. |
| `/auth/invite` | Accept invite | Set name and password, land in your workspace. |
| `/queue` | **Review queue** (reviewers) | Saved views: My queue, Unassigned, High risk, Affiliates. Rows: title, workspace, type, product, risk score, status, assignee, age, flag counts. Claim, assign. Ordered by risk then age. |
| `/workspace/[id]` | **Workspace** | Folder tree (sidebar) + submissions list for the selected folder. Create folder, rename inline, drag and drop, new submission. |
| `/submissions/[id]` | **Submission page** — the heart of the product | Header: breadcrumbs, `Title — vX ⌄` version dropdown, status, risk score, Compare with an older version, decision buttons. **Left:** the content, with flagged text highlighted (text, email, URL) or numbered boxes drawn on the page (PDF, image). **Right:** flags panel — flag cards with severity, rule, citation, explanation, suggested fix, actions, thread. Selecting a flag selects its highlight and vice versa. **Activity** tab. Two modes: **draft mode** for submitters (editor, Check, Submit) and **review mode** for reviewers (confirm, dismiss, add flag by selecting text, request changes, approve, reject). |
| `/dashboard` | Manager dashboard | Volume, backlog, turnaround time, first-time approval rate, top violations, reviewer workload (charts). Audit trail CSV export by workspace and date range. |
| `/scorecards` | Affiliate scorecards | One row per affiliate: first-time approval rate, average revisions, top violation types, volume, turnaround. |
| `/settings` | Settings — **keep it minimal** | Members and roles, invite form, pending invites (revoke), create workspace, add members. One plain page. |
| `/rules` | Rule library (later) | View, enable / disable, test rules on sample text. |

**Overlays:** New submission modal (type, product, channel, folder) · invite modal · dismiss-reason modal · request-changes modal · notifications popover · version dropdown · ⌘K command palette (jump to any workspace, folder, submission, or action). Preference: **modals over side sheets**.

**App shell:** left sidebar with workspace switcher, saved views (compliance only), folder tree, role-based links (Dashboard, Scorecards, Settings), notifications and account at the bottom.

### The flows that matter most
1. **Review a submission** (reviewer, many times a day): open from queue → scan content and flags → confirm / dismiss each → decide → next item. Minimize clicks and eye travel.
2. **Revise and resubmit** (marketer / affiliate): see confirmed flags with suggested fixes → edit the draft → check again → submit v2 → reviewer sees what changed (Compare: inline red/green diff).
3. **Submit something new** (marketer / affiliate): new submission → paste or upload → Check → fix → Submit.

## 5. Competitors and references

| Product | What it is | Worth borrowing | Watch out for |
|---|---|---|---|
| **PerformLine** | Marketing compliance monitoring for consumer finance, incl. affiliate / partner content | Affiliate-centric views and scorecards | Monitoring-first; heavy enterprise UI |
| **Red Oak** | Compliance review workflow, long-established in financial services | Proven review workflow and audit trail | Dated, form-heavy interface |
| **Saifr** | AI that flags risky language in financial marketing | Inline AI flags with suggested rewrites | — |
| **Sedric** | AI compliance, checking content before submission | "Check before you submit" for creators | — |
| **Coverbase** | Marketing compliance with change detection | Inline diff of what changed; exam-ready exports | — |
| **Adclear**, **Haast** | AI-assisted financial-promotion review (UK / Australia) | Modern, lighter-weight review UX | — |
| **Ziflow**, **Adobe Workfront** | Creative proofing and approval (general marketing) | Annotations pinned on the asset; side-by-side compare; version stacks | Built for creative feedback, not regulation |
| **Linear**, **Obsidian** | Not competitors — the feel we want | Linear: fast keyboard-friendly queues, saved views, calm density. Obsidian: file-tree organization. | — |

Common pattern across the category: flags pinned directly on the asset, version compare, and audit-ready export. Our edge is throughput: a fast queue, a single focused review screen, and AI flags that carry across versions with their discussion threads.

## 6. Experience principles (decided)

- **Throughput first.** The review screen should let a reviewer decide without hunting: content and flags side by side, decisions always in reach.
- **Calm and dense.** Like Linear: quiet chrome, compact rows, color only where it means something (status, severity, selection).
- **Feels instant.** Optimistic updates, skeleton loading states (not spinners), subtle quick transitions.
- **Navigation first, few shortcuts.** ⌘K palette, Esc, ⌘Enter in modals, J/K between flags on the submission page.
- **Modals over side sheets.**
- **Light mode only.** Desktop web first (reviewers work on laptops and large monitors); doesn't need to work on phones.

## 7. Taste — open, for Claude Design

- **Starting point:** neutral gray base with a **graphite** (near-black) accent; Linear / Obsidian feel.
- Open questions: typeface, exact palette and status / severity colors, iconography, density, how highlights and numbered boxes look on content, how the flag card and thread look, empty states, the product mark.

## 8. Constraints for whatever gets designed

- Built with **Next.js + Tailwind CSS v4 + shadcn/ui on Base UI**, **Motion** for animation, **Lucide** icons, **Tiptap** (rich text editor), **pdf.js** (PDF rendering), **D3** (charts), **dnd-kit** (drag and drop), **Sonner** (toasts). Designs should map onto these components and Tailwind tokens.
- Deliver tokens as CSS variables (colors, type scale, radius, spacing, shadows, motion).
- Accessible contrast (WCAG AA) for text and status colors; status must not rely on color alone.
- Every screen needs its **empty, loading, and error states**.

## 9. What we want back from Claude Design

1. A design system: tokens (color, type, spacing, radius, elevation, motion) and core components (buttons, inputs, badges for status / severity, flag card, rows, modals, popovers, sidebar).
2. High-fidelity screens, priority order: **submission page (review mode)** → review queue → submission page (draft mode) → new submission modal → workspace → dashboard → scorecards → settings → login.
3. Key states: flag selected, approve blocked, check running, AI failed, version compare, empty queue.

### Sample content for mockups
- Submission: "Spring personal loan email" by LoanCompareSite (affiliate), v2, in review, risk 7.
- Copy: "Borrow up to $40,000 with payments as low as $199/mo. Our 2-minute form — everyone qualifies."
- Flags: **Payment without APR** (high · Reg Z · 12 CFR 1026.24(d)) on "$199/mo"; **Implied guaranteed approval** (medium · UDAAP · AI) on "everyone qualifies"; **Missing lender disclosure** (low · rule).
- Workspaces: ClearPath Financial (internal), LoanCompareSite, RateRadar Reviews, The Frugal Ledger.
