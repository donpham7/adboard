# ClearPath Adboard — Personas

ClearPath Financial (fictional) is a national online consumer lender offering personal loans, credit cards, and mortgage prequalification. It markets through standard channels, including affiliate partners. Its compliance marketing review is currently run over Excel and email and is bottlenecking growth.

**Goal of the product:** increase the throughput of the compliance marketing team.

---

## Internal (ClearPath employees)

### 1. Compliance Reviewer — *primary user*
- **Role:** Reviews every marketing asset against lending rules (e.g., Reg Z trigger terms, UDAAP, prequalification language) and approves it or requests changes.
- **Pain today:** Excel tracker, scattered email threads, re-reading entire assets on every revision, typing the same comments repeatedly.
- **Needs:** Prioritized review queue, issues flagged automatically, saved/reusable comments, version diffs.
- **Success metric:** Reviewer throughput (assets reviewed per day, turnaround time).

### 2. Marketer
- **Role:** Creates ClearPath's own campaigns (ads, emails, landing pages, social) and submits them for approval.
- **Pain today:** No visibility into status, vague feedback, version confusion.
- **Needs:** Easy submission, clear status, specific actionable feedback, fast turnaround.

### 3. Affiliate Manager
- **Role:** Owns relationships with affiliate partners and is accountable for their compliance.
- **Pain today:** No cross-partner view; no record of which affiliates repeatedly break rules.
- **Needs:** Submissions filtered by affiliate, per-affiliate scorecard (approval rate, common violations, revision count), onboarding new partners.

### 4. Compliance Manager
- **Role:** Runs the reviewer team; answers to executives and regulators.
- **Pain today:** No workload visibility; audits require digging through inboxes.
- **Needs:** Metrics (volume, turnaround, backlog, top violations), work assignment, exportable audit trail.

---

## External

### 5. Affiliate Partner
- **Role:** Third-party site, publisher, or influencer paid to refer customers to ClearPath.
- **Pain / risk:** Doesn't know lending rules, submits risky copy, may edit content after approval. ClearPath is legally liable for what affiliates publish.
- **Needs:** Self-serve portal to submit content, instant automated pre-check before submitting, library of pre-approved disclosures, status and feedback.
- **Access:** Sees **only their own** submissions.

---

## How they fit together

```
Marketer / Affiliate Partner ──submit──▶ [Automated pre-check] ──▶ Reviewer queue
          ▲                                                           │
          └──────────── feedback / request changes ◀──────────────────┤
                                                                      ▼
                                                                  Approved
                                                                      │
Affiliate Manager ◀── per-affiliate scorecards ───────────────────────┤
Compliance Manager ◀── metrics, workload, audit log ──────────────────┘
```
