# ClearPath Adboard — Workflows

**ClearPath Adboard** is the marketing compliance review product built for ClearPath Financial.

**Goal (from the brief):** increase the throughput of the compliance marketing team, whose review process (Excel + email) is bottlenecking growth.

Related docs: [PERSONAS.md](PERSONAS.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [DATA_MODEL.md](DATA_MODEL.md) · [REGULATIONS.md](REGULATIONS.md)

---

## Core concepts

| Concept | What it is |
|---|---|
| **Workspace** | The access boundary. One internal ClearPath workspace for its own marketing, plus one per affiliate partner. |
| **Submission** | One marketing asset going through review (URL, rich text, email, PDF, or image). |
| **Draft** | The editable working copy of a submission. Submitting it creates a new version. |
| **Version** | An immutable snapshot of a submission's content (v1, v2, …). |
| **Flag** | A compliance issue: which rule it breaks (from the rule library), why, and a suggested fix. Found by fixed rules, by AI, or added by a reviewer. Has a status and a comment thread, and persists across versions. |
| **Risk score** | 1–10, calculated from the submission's open and confirmed flags; orders the review queue. |
| **Audit log** | Append-only record of every action. |

Full schema: [DATA_MODEL.md](DATA_MODEL.md).

### Who sees what

| Role | Workspaces visible |
|---|---|
| Compliance Reviewer, Compliance Manager | All |
| Affiliate Manager | All affiliate workspaces |
| Marketer | The internal workspace, plus affiliate workspaces they're added to |
| Affiliate user | Only their own affiliate workspaces |

Everyone who can see a submission sees all of its flags, comments, decisions, and activity history. There are no private notes.

### Submission lifecycle

```
Draft ──submit──▶ In Review ──approve──▶ Approved
                     │  ▲
     request changes ▼  │ submit new version
              Changes Requested

In Review ──reject──▶ Rejected
Any submitted status ──withdraw──▶ Withdrawn
```

- Drafts can be deleted. Once submitted, a submission can only be withdrawn.

### Flag lifecycle

```
open ──▶ confirmed ──▶ resolved
  │                       ▲
  ├──▶ dismissed (reason required)
  └──▶ outdated (no longer present in a newer version)
```

- Only **compliance reviewers and managers** can confirm, resolve, or dismiss a flag.
- **outdated** is set by the system when a re-check shows the flagged issue is gone.
- A reviewer can **reopen** a confirmed or dismissed flag if they change their mind.
- Every flag has a **comment thread** (reviewer ↔ submitter).

---

## Must-have workflows

### W1. Workspaces, users, and access
**Who:** Compliance Manager, Affiliate Manager

- Auth is **real, via Supabase**, and **invite-only**. Only the initial base data (internal workspace, a few affiliate workspaces, first users) is **seeded**; everything after that is created in the app.
1. Create a workspace for a new affiliate partner (e.g. "LoanCompareSite").
2. Invite people by email with a role:
   - **Compliance Manager** invites internal staff: Compliance Reviewer, Compliance Manager, Marketer, Affiliate Manager.
   - **Affiliate Manager** invites **affiliate users** into an affiliate workspace.
3. Add marketers to affiliate workspaces when they help there.
4. Invited users accept, sign in through Supabase, and land in their workspace.
5. Access is enforced with Supabase row-level security, not only in the UI.

### W3. Create a submission and check before submitting
**Who:** Marketer, affiliate user

1. **New submission** → choose type: **rich text**, **web page** (a public address), **email** (paste the HTML or choose a `.eml` file), **PDF** (up to 25 MB), or **image** (PNG, JPEG, GIF or WebP, up to 5 MB).
2. Choose the product (personal loan, credit card, mortgage prequalification) and channel. This creates a **draft**.
3. As soon as the page, email or file is added, its words are read and shown: a web page's readable text, an email's subject and text, a PDF's text (Claude reads scanned pages), or the words Claude reads in an image. That's what gets checked and sent. A web page can be read again if it has changed.
4. **Check** → runs the automated check (W4) on the draft; flags appear as highlights on the text beside a flags panel. For a web page, email, PDF or image, the text sits under the original.
5. Edit and re-check as often as needed. Draft checks are not audited and don't create real flags.
6. **Send for review** (with an optional note) → creates **v1** and returns straight away; status becomes **In Review**. The check runs in the background, and the ad shows "Checking for issues…" until it finishes and its flags are stored.
   - Submitting is allowed while flags remain; they become real flags for the reviewer to decide on.

### W4. Automated check (system)

1. **Fixed rules (deterministic):** e.g.
   - "Guaranteed approval", "no credit check" (UDAAP)
   - "Pre-approved" used for a prequalification product
   - Mortgage content missing NMLS ID / Equal Housing language
   - Rates or terms ClearPath doesn't actually offer (checked against the product terms config)
2. **Claude review:** writes a specific explanation and fix for each rule finding, and finds judgment problems, e.g. a payment or rate without the APR shown clearly, a 0% rate not labeled "intro", misleading claims, missing context, implied guarantees. On v2+, it receives the **previous flags as context** and reports which are still present.
3. Each finding becomes a **Flag** that references a rule, with its position in the content. All flags are saved together when the check finishes.
4. The submission's **risk score** (1–10) is recalculated.
5. If Claude fails, it retries up to 3 times. After that the rule flags are kept with their general wording, and anyone reviewing or writing can try the AI check again.

### W5. Triage the queue
**Who:** Compliance Reviewer, Compliance Manager

- Saved views, Linear-style: **My queue**, **Unassigned**, **High risk**, **Affiliates**.
- Ordered by risk score (highest first), then age.
- A reviewer **claims** a submission, or a manager **assigns** it.

### W6. Review a submission
**Who:** Compliance Reviewer

1. Content on the left, flags on the right; clicking a flag selects its highlight, and clicking a highlight selects its flag.
2. For each flag: **confirm**, **dismiss** (reason required), or **comment** in its thread.
   - Each flag shows its **suggested wording**: the words that would fix it. The check writes it; the reviewer can **edit** it, or ask Claude for it with **Suggest with Claude** and edit before saving. Wording a reviewer saved shows their name.
3. **Add a flag manually** by selecting text, for anything the checks missed. Pick the rule it breaks, or **Something else** with an explanation.
   - Claude writes suggested wording for it right away. The card says "Claude is writing suggested wording…" until it arrives. A reviewer can change it or write their own. Claude never replaces wording a reviewer wrote.
4. Decide:
   - **Request changes**: needs at least one confirmed flag, and every flag reviewed. The submitter gets the confirmed flags and an optional note.
   - **Approve**: **blocked until every flag is closed** (resolved, dismissed, or outdated).
   - **Reject**: a hard no (e.g. the affiliate may not promote this product). Needs a reason.
5. Each decision is saved right away and the next review opens.

### W7. Revise and resubmit
**Who:** Marketer, affiliate user

1. Open the ad: the draft is refilled from the latest version, and the panel lists the confirmed flags with the reviewer's note and each flag's **suggested wording**. Reply in the threads.
   - Rich text: the draft comes back with each confirmed flag's suggested wording already in place of the flagged words, and marked. Wording for something missing is added at the end.
   - Web page, email, PDF, image: these are fixed in the original, so nothing is put in; the **flagged words are marked**.
2. Fix the copy:
   - Rich text: check the wording that was put in. **Put back the original** returns a flag's flagged words, and **Use this wording** puts the suggestion back in (or **Add to my copy** when something is missing). Each change can be undone in the editor.
   - Web page, email, PDF, image: the marks are on the words the reviewer checked, and **Copy wording** copies each suggestion to paste into the page, email or file.
   - Re-check if wanted.
3. Send → creates **v2** and returns straight away. All checks re-run in the background:
   - **Rule flags:** same rule + same quote → carried forward; gone → **outdated**.
   - **AI and reviewer-added flags:** the AI reports which previous flags are still present → carried forward; the rest → **outdated**. Flags a reviewer already dismissed keep that decision.
   - Carried flags **keep their thread**; new issues become new flags.
4. Status returns to **In Review** with the **same reviewer**, who can switch versions (`Version N ⌄`) and use **Compare** to see a v1 → v2 diff.

### W8. Approve and record (system, on approval)

- Records the decision (who, when, which version) and sets the submission's approved version.
- Writes an **audit log** entry, including the final state of every flag.
- Approvals do not expire.

### W10. Notifications
**Who:** Everyone

- The server writes a notification (title, text, link) when: an ad is assigned to you; a new version is sent for your review; your ad gets changes requested, approved, or rejected; someone comments on a flag thread you're in. Nobody is notified of their own action.
- The app checks every 30 seconds and shows each new one once, as a toast with an **Open** button. There's no list of past notifications.

### W11. Manager throughput view
**Who:** Compliance Manager

- Last 30 days, each number next to the 30 days before: ads reviewed (decisions made), median time from sent to decision, **first-time approval rate**, waiting now and the oldest wait.
- A small table: decisions per reviewer and each one's median time.

---

## Should-have

### W12. Rule library
**Who:** Compliance Manager

- In **Settings → Rules**. Add a rule as **Words not allowed**, **Words required**, or **AI check** (describe the problem in plain words; Claude looks for it in every ad the rule applies to); edit its name, explanation, suggested wording, regulation, severity, and where it applies; switch it off (rules are never deleted).
- **Suggested rules:** problems reviewers flagged as "Something else" in the last 90 days, grouped by the flagged words, with how often and by how many reviewers. **Make a rule** fills in the form from the words and the reviewer's note; once used, the suggestion disappears.
- In **Settings → Product terms**, edit what ClearPath offers: APR ranges, loan amounts, repayment terms, fees, the card's intro offer and annual fee, and the mortgage NMLS ID.
- Every change is audited, with before and after.
- Testing rules against sample text comes later.

### W9. Drift monitoring — built last
**Who:** System; findings go to Reviewers

- Scope: **approved URL submissions only**. Images, PDFs, and emails are reviewed before publication only.
1. Hourly (Supabase pg_cron), plus a "Check now" button: for each monitored URL, `fetchPageText(url)` → `{ text, hash }`.
2. Compare with the approved version:
   - **Matches approved** → nothing to do.
   - **Drifted** → store the live page as a new version, run W4 on it, show the diff, and put the submission back in the review queue.
   - **Unreachable** → record it and retry next sweep.
3. The reviewer handles it like any review: request changes or approve the new text.
4. Adds a **Drifted** saved view and drift notifications.

---

## Deferred

- Folders and the ⌘K command palette
- Affiliate scorecards
- Audit export (CSV or PDF exam packet)
- Email notifications (toasts only for now)
- AI evaluation set
- Pages that need JavaScript to render (headless browser or Exa)

## Out of scope (descoped)

- Discovering unknown pages that mention the brand ("never approved" pages) and any unattributed inbox
- Monitoring other companies
- "Mark as live" step for non-URL submissions
- Monitoring images, PDFs, or emails after publication
- Approval expiry
- Private/internal-only notes
