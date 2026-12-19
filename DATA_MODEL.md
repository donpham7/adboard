# ClearPath Adboard — Data Model

Postgres (Supabase) data model for **ClearPath Adboard**, the marketing compliance review product built for ClearPath Financial.

Related docs: [ARCHITECTURE.md](ARCHITECTURE.md) · [WORKFLOWS.md](WORKFLOWS.md) · [PERSONAS.md](PERSONAS.md) · [REGULATIONS.md](REGULATIONS.md)

**Conventions**
- Primary keys are `uuid` (`gen_random_uuid()`) unless noted.
- Timestamps are `timestamptz`, defaulting to `now()`.
- Fixed value sets are Postgres enums (listed in §1).
- **One company only** (ClearPath Financial): there is no organizations table.
- **Nothing is hard-deleted after submission.** Drafts can be deleted; submitted work can only be withdrawn.

---

## Overview

```
auth.users ─1:1─ profiles ──┬──< workspace_members >── workspaces ──< folders (nested via parent_id)
                            │                               │
                            ├──< invitations                └──< submissions ──┬── submission_drafts (1:1)
                            │                                                  ├──< submission_versions
                            ├──< notifications                                 ├──< check_runs
                            │                                                  ├──< flags ──┬──< flag_occurrences (per version)
                            └── audit_events (append-only)                     │            └──< flag_comments
                                                                               └──< review_decisions
```

Every flag points at a rule: `rules ──< flags`. `product_terms` holds one row per product.

**17 tables:** `profiles`, `invitations`, `workspaces`, `workspace_members`, `folders`, `submissions`, `submission_drafts`, `submission_versions`, `rules`, `product_terms`, `check_runs`, `flags`, `flag_occurrences`, `flag_comments`, `review_decisions`, `notifications`, and the append-only `audit_events`.

---

## 1. Enums

| Enum | Values |
|---|---|
| `user_role` | `compliance_reviewer`, `compliance_manager`, `marketer`, `affiliate_manager`, `affiliate_user` |
| `workspace_kind` | `internal`, `affiliate` |
| `invitation_status` | `pending`, `accepted`, `revoked`, `expired` |
| `content_type` | `url`, `rich_text`, `email`, `pdf`, `image` |
| `product` | `personal_loan`, `credit_card`, `mortgage_prequal` |
| `channel` | `web`, `social`, `email`, `sms`, `display_ad`, `search_ad`, `video`, `print`, `other` |
| `submission_status` | `draft`, `in_review`, `changes_requested`, `approved`, `rejected`, `withdrawn` |
| `rule_kind` | `banned_phrase`, `required_phrase`, `trigger_companion`, `product_terms`, `ai`, `manual` |
| `rule_severity` | `high`, `medium`, `low` |
| `check_scope` | `draft`, `version` |
| `check_status` | `running`, `done`, `failed` |
| `flag_source` | `rule`, `ai`, `manual` |
| `flag_status` | `open`, `confirmed`, `dismissed`, `resolved`, `outdated` |
| `match_kind` | `new`, `carried` |
| `review_decision` | `approved`, `changes_requested`, `rejected` |
| `actor_kind` | `user`, `system` |

---

## 2. People and access

### `profiles`
One row per user, created when an invited user accepts.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | = `auth.users.id` |
| `email` | text | not null, unique |
| `full_name` | text | |
| `role` | `user_role` | not null |
| `created_at` | timestamptz | |

Deactivating a user is done by banning them in Supabase Auth (blocks sign-in); the profile stays for the audit trail.

### `invitations`
Records the role and workspace an invited person receives. Supabase Auth sends the actual invite email.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `email` | text | not null |
| `role` | `user_role` | not null |
| `workspace_id` | uuid FK → `workspaces` | nullable; workspace to join on acceptance |
| `invited_by` | uuid FK → `profiles` | not null |
| `status` | `invitation_status` | default `pending` |
| `created_at` | timestamptz | |
| `accepted_at` | timestamptz | |

**Who can invite:**
- **Compliance Manager** → internal staff (`compliance_reviewer`, `compliance_manager`, `marketer`, `affiliate_manager`)
- **Affiliate Manager** → `affiliate_user` into an affiliate workspace

On acceptance, a database trigger creates the `profiles` row and, if `workspace_id` is set, the `workspace_members` row.

### `workspaces`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | not null |
| `kind` | `workspace_kind` | not null |
| `created_by` | uuid FK → `profiles` | |
| `created_at` | timestamptz | |

There is one `internal` workspace (ClearPath's own marketing) and one `affiliate` workspace per affiliate partner.

### `workspace_members`

| Column | Type | Notes |
|---|---|---|
| `workspace_id` | uuid FK → `workspaces` | composite PK |
| `user_id` | uuid FK → `profiles` | composite PK |
| `added_by` | uuid FK → `profiles` | |
| `created_at` | timestamptz | |

A person can belong to several workspaces.

### Who sees what

| Role | Workspaces visible |
|---|---|
| `compliance_reviewer`, `compliance_manager` | All |
| `affiliate_manager` | All `affiliate` workspaces |
| `marketer` | The `internal` workspace plus any affiliate workspaces they're a member of |
| `affiliate_user` | Only the affiliate workspaces they're a member of |

Within a visible workspace, users see all its folders, submissions, versions, flags, comments, decisions, and the audit events for those submissions. There are no private or internal-only notes.

---

## 3. Organization

### `folders`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `workspace_id` | uuid FK → `workspaces` | not null |
| `parent_id` | uuid FK → `folders` | nullable (null = top level) |
| `name` | text | not null |
| `created_by` | uuid FK → `profiles` | |
| `created_at`, `updated_at` | timestamptz | |

- A folder's parent must be in the same workspace.
- Folders are sorted by name.
- Folders are optional: a submission can sit at the workspace root.
- Not used by the app yet: folders are deferred.

---

## 4. Submissions and content

### `submissions`
The review item.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `workspace_id` | uuid FK → `workspaces` | not null |
| `folder_id` | uuid FK → `folders` | nullable; same workspace |
| `title` | text | not null |
| `content_type` | `content_type` | not null |
| `product` | `product` | not null; scopes rules, product-terms checks, AI context, metrics |
| `channel` | `channel` | not null |
| `status` | `submission_status` | default `draft` |
| `risk_score` | smallint | 1–10, null while `draft` (see §7) |
| `current_version_id` | uuid FK → `submission_versions` | null while `draft` |
| `approved_version_id` | uuid FK → `submission_versions` | set on approval |
| `assignee_id` | uuid FK → `profiles` | reviewer who claimed or was assigned it |
| `submitted_by` | uuid FK → `profiles` | not null (creator) |
| `created_at`, `updated_at` | timestamptz | |

**Status transitions**
```
draft ──submit──▶ in_review ──approve──▶ approved
                     │  ▲
     request changes ▼  │ submit new version
              changes_requested
                     │
in_review ──reject──▶ rejected
any submitted status ──withdraw──▶ withdrawn
```
- `draft` submissions can be deleted. After the first submit, submissions can only be `withdrawn`.

### Content columns
Shared by `submission_drafts` and `submission_versions`. Which ones are used depends on `content_type`:

| Column | Type | Used by |
|---|---|---|
| `rich_text` | jsonb | `rich_text` (Tiptap document JSON) |
| `email_subject` | text | `email` |
| `email_html` | text | `email` (pasted HTML, or read from a `.eml` file in the browser; the file isn't kept) |
| `source_url` | text | `url` |
| `file_path` | text | `pdf`, `image` (storage **path**, never a signed URL) |
| `file_name` | text | original file name |
| `file_mime` | text | sniffed content type |
| `file_size` | integer | bytes (PDFs ≤ 25 MB, images ≤ 5 MB) |

### `submission_drafts`
The editable working copy. "Check before submit" runs against it.

| Column | Type | Notes |
|---|---|---|
| `submission_id` | uuid PK, FK → `submissions` | one draft per submission |
| *content columns* | | see above |
| `extracted_text` | text | the words read from its web page, email, PDF or image; null until read |
| `updated_at` | timestamptz | |

- Created when a submission is created; on submit, its content is copied into a new version.
- `extracted_text` is read as soon as the content is added, so the writer sees it and Check and Send don't read it again. Only the server sets it; when the writer changes the content the database clears it, so it always belongs to the content that's there. Sending copies it to the version's `extracted_text`.
- After `changes_requested`, the draft is refilled from the latest version (its words included) so the submitter can edit and resubmit.
- Sending calls `submit_draft(submission_id, note, version_id)`. The server picks the new version's id first and copies a PDF or image into that version's folder, then passes the id, so the version's `file_path` points at its own copy. The function refuses a draft with no content for its type.

### `submission_versions`
Immutable snapshots.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `submission_id` | uuid FK → `submissions` | not null |
| `version_number` | integer | not null; unique per submission (1, 2, 3, …) |
| *content columns* | | see above |
| `extracted_text` | text | text used by rules, AI, and diffs |
| `position_map` | jsonb | maps `extracted_text` back to the source (see §5) |
| `submit_note` | text | optional, e.g. why it was submitted with open flags |
| `created_by` | uuid FK → `profiles` | |
| `created_at` | timestamptz | |

- **Content columns never change** (enforced by a trigger).
- `extracted_text` and `position_map` may be **set once** after creation, by the server, when the version's text is read.

---

## 5. Rules, checks and flags

### `rules`
The rule catalog. Compliance managers add and edit rules in the app; the rule engine reads the active ones.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | readable key, e.g. `UDAAP_GUARANTEED_APPROVAL` |
| `title` | text | not null |
| `regulation` | text | not null; e.g. Reg Z, UDAAP, ECOA, FTC |
| `citation` | text | e.g. 12 CFR 1026.24(d) |
| `description` | text | not null; what it checks; the default explanation on a flag |
| `suggested_fix` | text | the default fix shown on a flag |
| `severity` | `rule_severity` | not null |
| `kind` | `rule_kind` | not null |
| `params` | jsonb | what the kind needs: phrases for the word kinds, the measure for product terms; `{}` for AI rules |
| `products` | `product[]` | where it applies; empty = all |
| `channels` | `channel[]` | empty = all |
| `content_types` | `content_type[]` | empty = all |
| `workspace_kinds` | `workspace_kind[]` | empty = all |
| `active` | boolean | default true |
| `source_flag_ids` | `uuid[]` | the "Something else" flags this rule was made from (suggested rules); empty otherwise |
| `updated_by` | uuid FK → `profiles` | |
| `created_at`, `updated_at` | timestamptz | |

**Kinds**
- `banned_phrase`: these words must not appear (e.g. "guaranteed approval"). Limited to a product, it covers product-specific wording such as "pre-approved" on mortgage prequalification.
- `required_phrase`: these words must appear (e.g. NMLS ID on mortgage ads).
- `trigger_companion`: no longer used. The three starter rules that used it became AI rules in step 7, since Reg Z asks for "clear and conspicuous", not a word count. The value stays in the enum so old check snapshots still read.
- `product_terms`: numbers in the ad must fall within `product_terms` (e.g. no rate below the lowest APR offered).
- `ai`: never matched by code. Claude reads the rule's description as what to look for and reports flags under it. Compliance managers can add their own.
- `manual`: never matched by code or AI; reviewers pick it when adding a flag. The starter rule `REVIEWER_OTHER` ("Something else") is `manual`, and a flag under it needs the reviewer's explanation. Repeated "Something else" flags are where new rules come from (step 6).

Rules are never deleted, only switched off, so old flags keep their rule. A rule's `id` and `kind` never change in the app (the database refuses it; the step 7 migration converted the three "nearby" rules once). In the app, compliance managers create `banned_phrase`, `required_phrase` and `ai` rules; rules of other kinds can be renamed, reworded, rescoped, or switched off, but not rebuilt. Everyone signed in can read rules; only compliance managers can add or edit them.

### `product_terms`
ClearPath's actual terms, one row per product. Edited by compliance managers.

| Column | Type | Notes |
|---|---|---|
| `product` | `product` PK | |
| `terms` | jsonb | not null; checked by the app. Loans: APR range, amounts, terms, fees. Cards: intro and ongoing APR, annual fee. Mortgage: NMLS ID. |
| `updated_by` | uuid FK → `profiles` | |
| `updated_at` | timestamptz | |

### `check_runs`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `submission_id` | uuid FK → `submissions` | not null |
| `version_id` | uuid FK → `submission_versions` | null for draft checks |
| `scope` | `check_scope` | `draft` or `version` |
| `status` | `check_status` | default `running` |
| `ai_status` | `check_status` | the Claude step; `failed` when it didn't finish (rule flags are still saved) |
| `attempt` | smallint | Claude step attempts, 1–3 |
| `error` | text | last failure |
| `model` | text | e.g. `claude-opus-5-5` |
| `prompt_version` | text | version of the AI prompt used |
| `draft_result` | jsonb | **draft checks only**: the flags found, overwritten on each check, never audited |
| `rules_snapshot` | jsonb | the rules and product terms this check used, so any result can be reproduced or compared later |
| `started_at`, `finished_at` | timestamptz | |
| `created_at` | timestamptz | |

- One run per check: rules and Claude together. Flags are saved when the run ends.
- The UI shows "Checking…" while a run is `running`.
- **Version checks** write real `flags` and `flag_occurrences`; **draft checks** only fill `draft_result`.
- A draft keeps one check run (unique per submission), overwritten on each "Check for issues".

### `flags`
One issue and its discussion thread. A flag persists across versions.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `submission_id` | uuid FK → `submissions` | not null |
| `rule_id` | text FK → `rules` | not null |
| `explanation` | text | not null; why *this* content breaks the rule |
| `suggested_fix` | text | wording that fixes it: replaces the flagged words, or is added when something is missing; at most 1,000 characters |
| `suggested_fix_by` | uuid FK → `profiles` | the reviewer who wrote or edited `suggested_fix`; null when it came from the rule, the check, or Claude. Set by the database |
| `source` | `flag_source` | `rule`, `ai`, or `manual` |
| `status` | `flag_status` | default `open` |
| `dismiss_reason` | text | required when `status = dismissed` |
| `reviewed_by` | uuid FK → `profiles` | last reviewer to confirm/dismiss/resolve |
| `reviewed_at` | timestamptz | |
| `created_by` | uuid FK → `profiles` | set for `manual` flags |
| `created_at` | timestamptz | |

**From `rules`, not stored on the flag:** title, regulation, citation, and severity. Every flag, including AI and manual flags, references a rule; `rules` includes AI-only rules (e.g. `UDAAP_MISLEADING_CLAIM`, `ECOA_DISCOURAGING_LANGUAGE`).

**Status rules**
- Only compliance reviewers and managers set `confirmed`, `dismissed`, or `resolved`.
- A reviewer can set a `confirmed` or `dismissed` flag back to `open` (reopen). A manual flag must use an active rule.
- The system sets `outdated` when an `open` or `confirmed` flag is gone from a new version. A `dismissed` or `resolved` flag that is gone keeps its status.
- A submission cannot be approved while any of its flags is `open` or `confirmed`.

**Suggested wording rules**
- Reviewers can change `suggested_fix` only while the submission is `in_review`, and never on an `outdated` flag. Blank wording is stored as null.
- Re-running the AI check never overwrites wording a reviewer wrote.
- When a reviewer adds a flag, Claude writes its `suggested_fix` (only if no reviewer has written one meanwhile). `suggested_fix_by` stays null, and the audit event is `flag.wording_changed` with no actor and `metadata.by = "claude"`.

### `flag_occurrences`
Where a flag appears in each version. One flag can appear in several versions at different positions.

| Column | Type | Notes |
|---|---|---|
| `flag_id` | uuid FK → `flags` | composite PK |
| `version_id` | uuid FK → `submission_versions` | composite PK |
| `quoted_text` | text | the exact passage |
| `location` | jsonb | see shapes below |
| `match_kind` | `match_kind` | `new` (first seen here) or `carried` (matched from the previous version) |

**`location` shape**
```json
{ "type": "text", "field": "body", "start": 120, "end": 168 }
```
Character positions in the version's `extracted_text`, for every content type; null when the quoted words couldn't be found in the text. (Shapes for boxes on a PDF page or image would be added with that viewer.)

**Carry-forward on a new version**
- Rule flags: same `rule_id` + same normalized quote → `carried`.
- AI and reviewer-added flags: Claude receives them and says which are still present, even if reworded, and where → `carried`. If the AI check doesn't finish, a flag whose quote is still in the text (or that was about the whole ad) is carried.
- Anything else found → a new flag with a `new` occurrence. A new AI finding in the same place as a carried flag of the same rule is dropped.
- Previous `open` or `confirmed` flags with no occurrence in the new version → `outdated`.

### `flag_comments`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `flag_id` | uuid FK → `flags` | not null |
| `author_id` | uuid FK → `profiles` | not null |
| `body` | text | not null |
| `created_at` | timestamptz | |
| `edited_at` | timestamptz | |

All comments are visible to everyone who can see the submission, affiliates included.

---

## 6. Decisions, notifications, and audit

### `review_decisions`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | identifies the approval (no separate approval code) |
| `submission_id` | uuid FK → `submissions` | not null |
| `version_id` | uuid FK → `submission_versions` | the version decided on |
| `decision` | `review_decision` | `approved`, `changes_requested`, `rejected` |
| `note` | text | optional |
| `decided_by` | uuid FK → `profiles` | not null |
| `decided_at` | timestamptz | |

- `changes_requested` requires at least one `confirmed` flag.
- `approved` requires no `open` or `confirmed` flags, and sets `submissions.approved_version_id`.

### `notifications`
One row per person to tell. The app shows each one once, as a toast.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK → `profiles` | recipient |
| `title` | text | e.g. "Changes requested" |
| `body` | text | e.g. "Priya Nair sent back “Holiday card email” with 2 issues." |
| `url` | text | where the toast's Open button goes, e.g. `/submissions/…` |
| `read_at` | timestamptz | set once the toast has been shown; null = not shown yet |
| `created_at` | timestamptz | |

- Only the server writes rows. Each person reads only their own and can set `read_at`.

### `audit_events`
**Append-only.** The database rejects `UPDATE` and `DELETE` on this table.

| Column | Type | Notes |
|---|---|---|
| `id` | bigint identity PK | ordered |
| `occurred_at` | timestamptz | |
| `actor_id` | uuid FK → `profiles` | null for system actions |
| `actor_kind` | `actor_kind` | `user` or `system` |
| `action` | text | see list below |
| `workspace_id` | uuid | for filtering and exports |
| `submission_id` | uuid | nullable |
| `version_id` | uuid | nullable |
| `flag_id` | uuid | nullable |
| `before` | jsonb | prior state, where relevant |
| `after` | jsonb | new state, where relevant |
| `metadata` | jsonb | e.g. model, prompt version, dismiss reason, export range |

**Actions**

| Area | Actions |
|---|---|
| Submissions | `submission.created`, `submission.submitted`, `submission.version_created`, `submission.withdrawn`, `submission.deleted_draft`, `submission.moved` |
| Checks | `check.started`, `check.completed`, `check.failed`, `check.retried` |
| Flags | `flag.created`, `flag.confirmed`, `flag.dismissed`, `flag.reopened`, `flag.resolved`, `flag.outdated`, `flag.comment_added`, `flag.wording_changed` |
| Review | `submission.claimed`, `submission.assigned`, `review.changes_requested`, `review.approved`, `review.rejected` |
| Access | `user.invited`, `invitation.revoked`, `user.joined`, `user.role_changed`, `user.removed`, `workspace.created`, `workspace.member_added`, `workspace.member_removed` |
| Organization | `folder.created`, `folder.renamed`, `folder.moved`, `folder.deleted` |
| Rules | `rule.created`, `rule.updated`, `product_terms.updated` |
| Exports | `export.audit_csv` |

Draft checks are not audited. Affiliates can read audit events for submissions in their workspaces; compliance staff can read all.

---

## 7. Risk score (1–10)

Deterministic, recalculated whenever a submission's flags change:

```
score = sum over open + confirmed flags of severity points
          high = 4, medium = 2, low = 1    (severity from rules)
        + 1 if the submission is in an affiliate workspace
risk_score = clamp(score, 1, 10)
```

The review queue is ordered by `risk_score` (highest first), then by submission age.

---

## 8. Kept outside the database (MVP)

| Item | Where |
|---|---|
| **Saved views** (My queue, Unassigned, High risk, Affiliates) | Code, as query filters |
| **Metrics** | The `throughput(p_days)` function, for compliance managers only: what the manager dashboard shows |

---

## 9. File storage

- One **private** bucket: `submission-files`.
- Paths: `{workspace_id}/{submission_id}/{draft | version_id}/{file_name}`. Files upload from the browser to the `draft` folder and are copied to the version's folder when it's sent.
- Tables store the **path**; files are viewed through short-lived **signed URLs** generated on demand.
- Storage access policies mirror workspace visibility (§2).

---

## 10. Integrity rules

Enforced in the database:
- Version content columns are immutable; `extracted_text` / `position_map` can be set only once.
- `audit_events` rejects `UPDATE` and `DELETE`.
- `(submission_id, version_number)` is unique.
- `folders.parent_id` and `submissions.folder_id` must belong to the same workspace.
- `flags.dismiss_reason` is required when `status = dismissed`.
- `flags.suggested_fix` changes only while the submission is in review, and records who changed it.
- `submission_drafts.extracted_text` is set only by the server and cleared when the content changes.
- A check run still `running` 10 minutes after it started counts as stopped: it no longer blocks approval.
- `risk_score` is between 1 and 10.
- `rules` rows can't be deleted.
- Row-Level Security on every table, following §2.

Enforced in server code (and double-checked in the approval function):
- Approval is blocked while any flag is `open` or `confirmed`.
- `changes_requested` requires at least one `confirmed` flag.
- Only compliance roles can change flag status or record decisions.
- Invitations follow the "who can invite" rules in §2.

---

## 11. Suggested indexes

- `submissions (workspace_id, status)`, `submissions (assignee_id, status)`, `submissions (status, risk_score desc, created_at)`
- `folders (workspace_id, parent_id)`
- `submission_versions (submission_id, version_number)`
- `check_runs (submission_id, scope, status)`
- `rules (active)`
- `flags (submission_id, status)`
- `flag_occurrences (version_id)`
- `flag_comments (flag_id, created_at)`
- `notifications (user_id, read_at, created_at desc)`
- `audit_events (submission_id, occurred_at)`, `audit_events (workspace_id, occurred_at)`
- `workspace_members (user_id)`

---

## 12. Deferred

Added in a later migration if and when drift monitoring is built:
- `drift_checks` table (per-URL sweep results: matches / drifted / unreachable)
- `submissions.monitoring_status`
- `submission_versions.origin` (`submitter` / `drift_capture`) and `content_hash`
- `review_decisions.content_hash`

Also deferred: audit export (CSV or PDF).
