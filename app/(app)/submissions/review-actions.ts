"use server"

import { refresh } from "next/cache"

import { AI_MODEL, wordingWithClaude } from "@/lib/ai/claude"
import { WORDING_MAX } from "@/lib/ai/wording"
import { recordAudit, type AuditAction } from "@/lib/audit"
import type { ProductTerms } from "@/lib/rules/engine"
import { isCompliance } from "@/lib/auth/roles"
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session"
import { notifyAssigned, notifyComment, notifyDecision } from "@/lib/notifications/notify"
import { prefillSentBackDraft } from "@/lib/review/prefill"
import { parseComment, parseReason } from "@/lib/review/validate"
import { parseNote, isUuid } from "@/lib/submissions/validate"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

// Review actions (step 5). Writes go through the person's own client, so the database's
// access rules and triggers decide what's allowed; the service role only writes the audit log.

export type ActionResult = { ok: true } | { ok: false; error: string }

type Supabase = Awaited<ReturnType<typeof createClient>>

const NOT_ALLOWED = "Only compliance reviewers can do that."
const GONE = "This submission can’t be found."

async function reviewer(): Promise<CurrentUser | null> {
  const user = await getCurrentUser()
  return isCompliance(user.role) ? user : null
}

async function submissionInfo(supabase: Supabase, submissionId: string) {
  const { data } = await supabase
    .from("submissions")
    .select("id, workspace_id, status, assignee_id, current_version_id")
    .eq("id", submissionId)
    .maybeSingle()
  return data
}

/** Acting on unassigned work makes it yours, the same as claiming it. */
async function takeIfUnassigned(
  supabase: Supabase,
  user: CurrentUser,
  s: { id: string; workspace_id: string; assignee_id: string | null },
) {
  if (s.assignee_id) return
  const { data } = await supabase
    .from("submissions")
    .update({ assignee_id: user.id })
    .eq("id", s.id)
    .is("assignee_id", null)
    .select("id")
  if (data?.length) {
    await recordAudit({ action: "submission.claimed", actorId: user.id, workspaceId: s.workspace_id, submissionId: s.id })
  }
}

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------

/**
 * Opens the reviewer's next submission: their own assigned work first, then the next
 * unassigned item, which becomes theirs. `skip` holds submissions whose decision is still
 * in its undo window. Returns the id, or null when there's nothing to review.
 */
export async function startNextReview(skip: string[] = []): Promise<string | null> {
  const user = await reviewer()
  if (!user) return null
  const supabase = await createClient()
  const skipIds = skip.filter(isUuid)

  const { count: mine } = await supabase
    .from("submissions")
    .select("id", { count: "exact", head: true })
    .eq("status", "in_review")
    .eq("assignee_id", user.id)
    .not("id", "in", `(${skipIds.join(",") || "00000000-0000-0000-0000-000000000000"})`)

  const { data: id, error } = await supabase.rpc("start_next_review", { p_skip: skipIds })
  if (error) {
    console.error("start_next_review failed", error.message)
    return null
  }
  if (id && !mine) {
    const s = await submissionInfo(supabase, id)
    if (s) await recordAudit({ action: "submission.claimed", actorId: user.id, workspaceId: s.workspace_id, submissionId: id })
  }
  return id ?? null
}

/** Takes an unassigned submission. */
export async function claimSubmission(submissionId: string): Promise<ActionResult> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }
  if (!isUuid(submissionId)) return { ok: false, error: GONE }
  const supabase = await createClient()
  const s = await submissionInfo(supabase, submissionId)
  if (!s) return { ok: false, error: GONE }
  if (s.assignee_id) return { ok: false, error: "Someone already took this one." }
  await takeIfUnassigned(supabase, user, s)
  refresh()
  return { ok: true }
}

/** Gives a submission to a compliance reviewer or manager, or to no one (null). */
export async function assignSubmission(submissionId: string, assigneeId: string | null): Promise<ActionResult> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }
  if (!isUuid(submissionId) || (assigneeId !== null && !isUuid(assigneeId))) return { ok: false, error: GONE }
  const supabase = await createClient()
  const s = await submissionInfo(supabase, submissionId)
  if (!s) return { ok: false, error: GONE }
  if (s.assignee_id === assigneeId) return { ok: true }

  const { error } = await supabase.from("submissions").update({ assignee_id: assigneeId }).eq("id", submissionId)
  if (error) return { ok: false, error: "Couldn’t assign it. Pick a compliance reviewer." }
  await recordAudit({
    action: assigneeId === user.id ? "submission.claimed" : "submission.assigned",
    actorId: user.id,
    workspaceId: s.workspace_id,
    submissionId,
    metadata: { from: s.assignee_id, to: assigneeId },
  })
  if (assigneeId && assigneeId !== user.id) await notifyAssigned(submissionId, assigneeId, user.id)
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Flags
// ---------------------------------------------------------------------------

/** Confirm, dismiss (with a reason), or reopen a flag. */
export async function setFlagStatus(
  flagId: string,
  status: "confirmed" | "dismissed" | "open",
  reason?: string,
): Promise<ActionResult> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }
  if (!isUuid(flagId)) return { ok: false, error: "This flag can’t be found." }

  let dismissReason: string | null = null
  if (status === "dismissed") {
    const parsed = parseReason(reason, "dismiss")
    if (!parsed.ok) return parsed
    dismissReason = parsed.text
  }

  const supabase = await createClient()
  const { data: flag } = await supabase
    .from("flags")
    .select("id, status, submission_id")
    .eq("id", flagId)
    .maybeSingle()
  if (!flag) return { ok: false, error: "This flag can’t be found." }
  if (flag.status === "outdated") return { ok: false, error: "This flag no longer applies, so it can’t change." }
  const s = await submissionInfo(supabase, flag.submission_id)
  if (!s) return { ok: false, error: GONE }
  if (s.status !== "in_review") return { ok: false, error: "Flags can only change while the submission is in review." }

  const { error } = await supabase
    .from("flags")
    .update({ status, dismiss_reason: dismissReason })
    .eq("id", flagId)
  if (error) return { ok: false, error: "Couldn’t save that. Try again." }

  await supabase.rpc("refresh_risk_score", { p_submission_id: flag.submission_id })
  await takeIfUnassigned(supabase, user, s)
  const action: AuditAction =
    status === "confirmed" ? "flag.confirmed" : status === "dismissed" ? "flag.dismissed" : "flag.reopened"
  await recordAudit({
    action,
    actorId: user.id,
    workspaceId: s.workspace_id,
    submissionId: s.id,
    versionId: s.current_version_id ?? undefined,
    flagId,
    metadata: { from: flag.status, ...(dismissReason ? { reason: dismissReason } : {}) },
  })
  refresh()
  return { ok: true }
}

/**
 * Flags words a reviewer selected (`start`/`end` are plain-text offsets in the version), or
 * the whole version when they're null. The quote is taken from the saved text, never from
 * the browser.
 */
export async function addFlag(input: {
  submissionId: string
  ruleId: string
  start: number | null
  end: number | null
  note: string
}): Promise<{ ok: true; flagId: string } | { ok: false; error: string }> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }
  if (!isUuid(input.submissionId)) return { ok: false, error: GONE }

  const supabase = await createClient()
  const s = await submissionInfo(supabase, input.submissionId)
  if (!s?.current_version_id) return { ok: false, error: GONE }
  if (s.status !== "in_review") return { ok: false, error: "Flags can only be added while the submission is in review." }

  const { data: rule } = await supabase
    .from("rules")
    .select("id, kind, description, suggested_fix, active")
    .eq("id", input.ruleId)
    .maybeSingle()
  if (!rule?.active) return { ok: false, error: "Pick a rule from the list." }

  const note = input.note.trim()
  if (rule.kind === "manual" && !note) return { ok: false, error: "Say what’s wrong, so the writer knows what to fix." }
  if (note.length > 2000) return { ok: false, error: "Keep it under 2,000 characters." }

  const { data: version } = await supabase
    .from("submission_versions")
    .select("id, extracted_text")
    .eq("id", s.current_version_id)
    .maybeSingle()
  const text = version?.extracted_text ?? ""
  let quote: string | null = null
  let location: { type: "text"; field: "body"; start: number; end: number } | null = null
  if (input.start !== null && input.end !== null) {
    const start = Math.trunc(input.start)
    const end = Math.trunc(input.end)
    if (start < 0 || end <= start || end > text.length) return { ok: false, error: "Select the words again and retry." }
    quote = text.slice(start, end)
    location = { type: "text", field: "body", start, end }
  }

  const flagId = crypto.randomUUID()
  const { error } = await supabase.from("flags").insert({
    id: flagId,
    submission_id: s.id,
    rule_id: rule.id,
    explanation: note || rule.description,
    suggested_fix: rule.suggested_fix,
    source: "manual",
    status: "open",
    created_by: user.id,
  })
  if (error) return { ok: false, error: "Couldn’t add the flag. Try again." }
  const { error: occError } = await supabase.from("flag_occurrences").insert({
    flag_id: flagId,
    version_id: s.current_version_id,
    quoted_text: quote,
    location,
    match_kind: "new",
  })
  if (occError) console.error("flag occurrence insert failed", flagId, occError.message)

  await supabase.rpc("refresh_risk_score", { p_submission_id: s.id })
  await takeIfUnassigned(supabase, user, s)
  await recordAudit({
    action: "flag.created",
    actorId: user.id,
    workspaceId: s.workspace_id,
    submissionId: s.id,
    versionId: s.current_version_id,
    flagId,
    metadata: { rule_id: rule.id, source: "manual" },
  })
  refresh()
  return { ok: true, flagId }
}

/** A reply on a flag. Anyone who can see the submission can reply, partners included. */
export async function addComment(flagId: string, body: string): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (!isUuid(flagId)) return { ok: false, error: "This flag can’t be found." }
  const parsed = parseComment(body)
  if (!parsed.ok) return parsed

  const supabase = await createClient()
  const { data: flag } = await supabase.from("flags").select("id, submission_id").eq("id", flagId).maybeSingle()
  if (!flag) return { ok: false, error: "This flag can’t be found." }
  const s = await submissionInfo(supabase, flag.submission_id)
  if (!s) return { ok: false, error: GONE }

  const { data: comment, error } = await supabase
    .from("flag_comments")
    .insert({ flag_id: flagId, author_id: user.id, body: parsed.text })
    .select("id")
    .single()
  if (error) return { ok: false, error: "Couldn’t send your reply. Try again." }
  await recordAudit({
    action: "flag.comment_added",
    actorId: user.id,
    workspaceId: s.workspace_id,
    submissionId: s.id,
    flagId,
  })
  await notifyComment(flagId, comment.id, user.id)
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Suggested wording
// ---------------------------------------------------------------------------

const FLAG_GONE = "This flag can’t be found."

/** A flag a reviewer may still change: on a submission in review, and not outdated. */
async function editableFlag(supabase: Supabase, flagId: string) {
  if (!isUuid(flagId)) return { ok: false as const, error: FLAG_GONE }
  const { data: flag } = await supabase
    .from("flags")
    .select("id, rule_id, explanation, suggested_fix, suggested_fix_by, source, status, submission_id")
    .eq("id", flagId)
    .maybeSingle()
  if (!flag) return { ok: false as const, error: FLAG_GONE }
  if (flag.status === "outdated") return { ok: false as const, error: "This flag no longer applies." }
  const s = await submissionInfo(supabase, flag.submission_id)
  if (!s) return { ok: false as const, error: GONE }
  if (s.status !== "in_review") {
    return { ok: false as const, error: "Wording can only change while the submission is in review." }
  }
  return { ok: true as const, flag, s }
}

type EditableFlag = Extract<Awaited<ReturnType<typeof editableFlag>>, { ok: true }>["flag"]

/** Asks Claude for wording that fixes this flag, given the version's words and the product's terms. */
async function claudeWording(supabase: Supabase, flag: EditableFlag, submissionId: string, versionId: string) {
  const [{ data: sub }, { data: version }, { data: occurrence }, { data: rule }] = await Promise.all([
    supabase.from("submissions").select("product, channel").eq("id", submissionId).maybeSingle(),
    supabase.from("submission_versions").select("extracted_text").eq("id", versionId).maybeSingle(),
    supabase
      .from("flag_occurrences")
      .select("quoted_text")
      .eq("flag_id", flag.id)
      .eq("version_id", versionId)
      .maybeSingle(),
    supabase.from("rules").select("title, description, regulation, citation").eq("id", flag.rule_id).maybeSingle(),
  ])
  if (!sub || !rule) return { ok: false as const, error: FLAG_GONE }
  const { data: terms } = await supabase.from("product_terms").select("terms").eq("product", sub.product).maybeSingle()

  return wordingWithClaude({
    text: version?.extracted_text ?? "",
    quote: occurrence?.quoted_text ?? null,
    rule,
    explanation: flag.explanation,
    current: flag.suggested_fix,
    scope: { product: sub.product, channel: sub.channel },
    terms: (terms?.terms ?? null) as ProductTerms | null,
  })
}

/**
 * Right after a reviewer adds a flag: Claude writes wording that fixes it, in place of the
 * rule's general wording. Saved as Claude's (no author), and never over wording a reviewer
 * has written meanwhile.
 */
export async function draftFlagWording(flagId: string): Promise<ActionResult> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }

  const supabase = await createClient()
  const found = await editableFlag(supabase, flagId)
  if (!found.ok) return found
  const { flag, s } = found
  if (flag.source !== "manual" || flag.suggested_fix_by !== null || !s.current_version_id) return { ok: true }

  const result = await claudeWording(supabase, flag, s.id, s.current_version_id)
  if (!result.ok) return { ok: false, error: "Claude couldn’t write wording for this flag. Write it yourself, or ask again." }
  if (result.wording === flag.suggested_fix) return { ok: true }

  const { data: saved } = await createAdminClient()
    .from("flags")
    .update({ suggested_fix: result.wording })
    .eq("id", flag.id)
    .is("suggested_fix_by", null)
    .eq("status", flag.status)
    .select("id")
    .maybeSingle()
  if (!saved) return { ok: true }

  await recordAudit({
    action: "flag.wording_changed",
    actorId: null,
    workspaceId: s.workspace_id,
    submissionId: s.id,
    versionId: s.current_version_id,
    flagId: flag.id,
    before: { suggested_fix: flag.suggested_fix },
    after: { suggested_fix: result.wording },
    metadata: { by: "claude", model: AI_MODEL },
  })
  refresh()
  return { ok: true }
}

/** Saves the wording the writer will see on this flag. Blank removes it. */
export async function saveSuggestedWording(flagId: string, wording: string): Promise<ActionResult> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }
  const text = wording.trim()
  if (text.length > WORDING_MAX) return { ok: false, error: "Keep it under 1,000 characters." }

  const supabase = await createClient()
  const found = await editableFlag(supabase, flagId)
  if (!found.ok) return found
  const { flag, s } = found
  if ((flag.suggested_fix ?? "") === text) return { ok: true }

  const { error } = await supabase
    .from("flags")
    .update({ suggested_fix: text || null })
    .eq("id", flagId)
  if (error) return { ok: false, error: "Couldn’t save the wording. Try again." }

  await takeIfUnassigned(supabase, user, s)
  await recordAudit({
    action: "flag.wording_changed",
    actorId: user.id,
    workspaceId: s.workspace_id,
    submissionId: s.id,
    versionId: s.current_version_id ?? undefined,
    flagId,
    before: { suggested_fix: flag.suggested_fix },
    after: { suggested_fix: text || null },
  })
  refresh()
  return { ok: true }
}

/**
 * Asks Claude for wording that fixes this flag. Nothing is saved: the reviewer edits it and
 * saves it themselves.
 */
export async function suggestWording(
  flagId: string,
): Promise<{ ok: true; wording: string } | { ok: false; error: string }> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }

  const supabase = await createClient()
  const found = await editableFlag(supabase, flagId)
  if (!found.ok) return found
  const { flag, s } = found
  if (!s.current_version_id) return { ok: false, error: GONE }

  const result = await claudeWording(supabase, flag, s.id, s.current_version_id)
  if (!result.ok) return { ok: false, error: "Claude couldn’t suggest wording right now. Try again, or write it yourself." }
  return result
}

// ---------------------------------------------------------------------------
// Decisions
// ---------------------------------------------------------------------------

const DECISION_AUDIT = {
  approved: "review.approved",
  changes_requested: "review.changes_requested",
  rejected: "review.rejected",
} as const

/**
 * Approve, request changes, or reject the current version. The database checks the rules
 * (no open or confirmed flags to approve, at least one confirmed flag to request changes,
 * a reason to reject).
 */
export async function decide(
  submissionId: string,
  versionId: string,
  decision: "approved" | "changes_requested" | "rejected",
  note?: string,
): Promise<ActionResult> {
  const user = await reviewer()
  if (!user) return { ok: false, error: NOT_ALLOWED }
  if (!isUuid(submissionId) || !isUuid(versionId)) return { ok: false, error: GONE }

  let text: string | null = null
  if (decision === "rejected") {
    const parsed = parseReason(note, "reject")
    if (!parsed.ok) return parsed
    text = parsed.text
  } else {
    const parsed = parseNote(note ?? "")
    if (!parsed.ok) return { ok: false, error: parsed.error }
    text = parsed.note
  }

  const supabase = await createClient()
  const s = await submissionInfo(supabase, submissionId)
  if (!s) return { ok: false, error: GONE }
  if (s.status !== "in_review") return { ok: false, error: "This was already decided." }
  if (s.current_version_id !== versionId) return { ok: false, error: "A newer version arrived. Reload to review it." }

  const { error } = await supabase.from("review_decisions").insert({
    submission_id: submissionId,
    version_id: versionId,
    decision,
    note: text,
    decided_by: user.id,
  })
  if (error) {
    const blocked = error.code === "23514"
    return {
      ok: false,
      error: blocked
        ? decision === "approved"
          ? "It can’t be approved while flags are open or a check is running."
          : "Confirm at least one flag before requesting changes."
        : "Couldn’t save the decision. Try again.",
    }
  }

  // Sent back: the writer's copy comes back with the suggested wording already in it.
  const prefilled = decision === "changes_requested" ? await prefillSentBackDraft(submissionId, versionId) : 0

  await supabase.rpc("refresh_risk_score", { p_submission_id: submissionId })
  await takeIfUnassigned(supabase, user, s)
  const metadata = { ...(text ? { note: text } : {}), ...(prefilled ? { wording_put_in: prefilled } : {}) }
  await recordAudit({
    action: DECISION_AUDIT[decision],
    actorId: user.id,
    workspaceId: s.workspace_id,
    submissionId,
    versionId,
    metadata: Object.keys(metadata).length ? metadata : undefined,
  })
  await notifyDecision(submissionId, decision, user.id)
  refresh()
  return { ok: true }
}
