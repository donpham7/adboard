"use server"

import { refresh } from "next/cache"
import { redirect } from "next/navigation"

import { recordAudit } from "@/lib/audit"
import { findingsToFlags, type FlagView, type RuleInfo } from "@/lib/checks/flag-view"
import { checkDraftCopy, checkVersion, retryAiCheck } from "@/lib/checks/pipeline"
import { canCreateSubmissions } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { emptyDoc, isEmptyDoc, isRichTextDoc } from "@/lib/rich-text/doc"
import { isEditable } from "@/lib/submissions/labels"
import {
  isUuid,
  parseNewSubmission,
  parseNote,
  type NewSubmissionFieldErrors,
} from "@/lib/submissions/validate"
import type { Json } from "@/lib/supabase/database.types"
import { createClient } from "@/lib/supabase/server"

// Every write goes through the person's own Supabase client, so the database's
// access rules decide what they may do. The service role only writes the audit log.

export type NewSubmissionState = {
  fieldErrors?: NewSubmissionFieldErrors
  error?: string
  values?: { title: string; product: string; channel: string }
}

export async function createSubmission(
  _prev: NewSubmissionState,
  formData: FormData,
): Promise<NewSubmissionState> {
  const user = await getCurrentUser()
  const values = {
    title: String(formData.get("title") ?? ""),
    product: String(formData.get("product") ?? ""),
    channel: String(formData.get("channel") ?? ""),
  }
  if (!canCreateSubmissions(user.role)) {
    return { values, error: "Your role reviews or manages work; it doesn’t send it." }
  }

  const parsed = parseNewSubmission({
    workspaceId: formData.get("workspaceId"),
    title: formData.get("title"),
    product: formData.get("product"),
    channel: formData.get("channel"),
  })
  if (!parsed.ok) return { values, fieldErrors: parsed.errors }
  const { workspaceId, title, product, channel } = parsed.value

  const supabase = await createClient()
  const { data: submission, error } = await supabase
    .from("submissions")
    .insert({
      workspace_id: workspaceId,
      title,
      content_type: "rich_text",
      product,
      channel,
      submitted_by: user.id,
    })
    .select("id")
    .single()
  if (error || !submission) {
    return { values, error: "We couldn’t create the draft. Check you’re in this workspace and try again." }
  }

  // The working copy starts empty; autosave fills it in.
  await supabase
    .from("submission_drafts")
    .insert({ submission_id: submission.id, rich_text: emptyDoc() as Json })

  await recordAudit({
    action: "submission.created",
    actorId: user.id,
    workspaceId,
    submissionId: submission.id,
    metadata: { title, content_type: "rich_text", product, channel },
  })

  redirect(`/submissions/${submission.id}`)
}

export type SaveResult = { ok: true; savedAt: string } | { ok: false; error: string; locked?: boolean }

/** Autosave: replaces the working copy. Only allowed while it's a draft or changes were requested. */
export async function saveDraft(submissionId: string, doc: unknown): Promise<SaveResult> {
  await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }
  if (!isRichTextDoc(doc)) return { ok: false, error: "This is too long to save. Split it into smaller pieces." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("submission_drafts")
    .upsert({ submission_id: submissionId, rich_text: doc as Json }, { onConflict: "submission_id" })
    .select("updated_at")
    .single()

  if (error || !data) {
    const locked = await isLocked(supabase, submissionId)
    return locked
      ? { ok: false, locked: true, error: "This was sent for review, so it can’t be edited now." }
      : { ok: false, error: "Couldn’t save. We’ll keep trying." }
  }
  return { ok: true, savedAt: data.updated_at }
}

export type SubmitResult = { ok: true } | { ok: false; error: string }

/** Saves the latest copy, then sends it: it becomes the next version and goes In review. */
export async function submitDraft(
  submissionId: string,
  doc: unknown,
  note: unknown,
): Promise<SubmitResult> {
  const user = await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }
  if (!isRichTextDoc(doc)) return { ok: false, error: "This is too long to send. Split it into smaller pieces." }
  if (isEmptyDoc(doc)) return { ok: false, error: "Add your copy before you send it." }
  const parsedNote = parseNote(note)
  if (!parsedNote.ok) return { ok: false, error: parsedNote.error }

  const supabase = await createClient()
  const { data: submission } = await supabase
    .from("submissions")
    .select("workspace_id")
    .eq("id", submissionId)
    .maybeSingle()
  if (!submission) return { ok: false, error: "This draft can’t be found." }

  const saved = await saveDraft(submissionId, doc)
  if (!saved.ok) return { ok: false, error: saved.error }

  const { data: versionId, error } = await supabase.rpc("submit_draft", {
    p_submission_id: submissionId,
    p_note: parsedNote.note ?? undefined,
  })
  if (error || !versionId) {
    return {
      ok: false,
      error:
        error?.code === "23514" && error.message.includes("only a draft")
          ? "This was already sent for review."
          : "Couldn’t send it. Try again.",
    }
  }

  const { data: version } = await supabase
    .from("submission_versions")
    .select("version_number")
    .eq("id", versionId)
    .single()

  await recordAudit({
    action: version?.version_number === 1 ? "submission.submitted" : "submission.version_created",
    actorId: user.id,
    workspaceId: submission.workspace_id,
    submissionId,
    versionId,
    metadata: { version_number: version?.version_number ?? null, note: parsedNote.note },
  })

  // The whole check (rules, then Claude) runs before this returns, so reviewers open it with
  // every flag in place.
  await checkVersion(submissionId, versionId)

  refresh()
  return { ok: true }
}

export type DraftCheckResult =
  | { ok: true; flags: FlagView[]; checkedAt: string; aiFinished: boolean }
  | { ok: false; error: string }

/**
 * "Check for issues": runs the whole check (rules and Claude) on the draft as it is now. Only a preview for the
 * person writing it; nothing is flagged or audited.
 */
export async function checkDraft(submissionId: string, doc: unknown): Promise<DraftCheckResult> {
  await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }
  if (!isRichTextDoc(doc)) return { ok: false, error: "This is too long to check. Split it into smaller pieces." }

  // The person's own client decides whether they can see and edit this draft.
  const supabase = await createClient()
  const { data: submission } = await supabase
    .from("submissions")
    .select("status")
    .eq("id", submissionId)
    .maybeSingle()
  if (!submission) return { ok: false, error: "This draft can’t be found." }
  if (!isEditable(submission.status)) return { ok: false, error: "This was sent for review, so there’s nothing to check here." }

  try {
    const { findings, checkedAt, aiFinished } = await checkDraftCopy(submissionId, doc)
    const ids = [...new Set(findings.map((f) => f.ruleId))]
    const { data: rules } = ids.length
      ? await supabase.from("rules").select("id, title, severity, regulation, citation").in("id", ids)
      : { data: [] as RuleInfo[] }
    const byId = new Map((rules ?? []).map((r) => [r.id, r]))
    return { ok: true, flags: findingsToFlags(findings, byId), checkedAt, aiFinished }
  } catch (error) {
    console.error("draft check failed", submissionId, error)
    return { ok: false, error: "Couldn’t check it just now. Try again." }
  }
}

export type RetryResult = { ok: true } | { ok: false; error: string }

/**
 * "Try again" when the AI check didn't finish. Anyone who can see the submission can ask,
 * while it's in review.
 */
export async function retryAiCheckAction(submissionId: string, versionId: string): Promise<RetryResult> {
  const user = await getCurrentUser()
  if (!isUuid(submissionId) || !isUuid(versionId)) return { ok: false, error: "This can’t be found." }

  const supabase = await createClient()
  const { data: submission } = await supabase
    .from("submissions")
    .select("status, current_version_id")
    .eq("id", submissionId)
    .maybeSingle()
  if (!submission) return { ok: false, error: "This can’t be found." }
  if (submission.status !== "in_review" || submission.current_version_id !== versionId) {
    return { ok: false, error: "This version isn’t in review any more." }
  }

  const outcome = await retryAiCheck(submissionId, versionId, user.id)
  refresh()
  if (outcome === "failed") return { ok: false, error: "The AI check didn’t finish again. Try again in a few minutes." }
  return { ok: true }
}

export type DeleteResult = { ok: false; error: string }

/** Deletes a draft that was never sent. Only the person who created it can. */
export async function deleteDraft(submissionId: string): Promise<DeleteResult> {
  const user = await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }

  const supabase = await createClient()
  const { data: submission } = await supabase
    .from("submissions")
    .select("workspace_id, title")
    .eq("id", submissionId)
    .maybeSingle()
  if (!submission) return { ok: false, error: "This draft can’t be found." }

  const { data: deleted } = await supabase
    .from("submissions")
    .delete()
    .eq("id", submissionId)
    .select("id")
  if (!deleted?.length) {
    return { ok: false, error: "Only the person who started a draft can delete it, and only before it’s sent." }
  }

  await recordAudit({
    action: "submission.deleted_draft",
    actorId: user.id,
    workspaceId: submission.workspace_id,
    submissionId,
    metadata: { title: submission.title },
  })

  redirect(`/workspace/${submission.workspace_id}`)
}

async function isLocked(supabase: Awaited<ReturnType<typeof createClient>>, submissionId: string) {
  const { data } = await supabase
    .from("submissions")
    .select("status")
    .eq("id", submissionId)
    .maybeSingle()
  return Boolean(data && data.status !== "draft" && data.status !== "changes_requested")
}
