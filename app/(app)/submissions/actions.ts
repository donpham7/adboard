"use server"

import { randomUUID } from "node:crypto"

import { refresh } from "next/cache"
import { redirect } from "next/navigation"
import { after } from "next/server"

import { recordAudit } from "@/lib/audit"
import { findingsToFlags, type FlagView, type RuleInfo } from "@/lib/checks/flag-view"
import {
  checkDraftCopy,
  checkDraftText,
  finishVersionCheck,
  retryAiCheck,
  startVersionCheck,
} from "@/lib/checks/pipeline"
import { isAllowedUrl } from "@/lib/content/fetch-page"
import { notifyVersionSent } from "@/lib/notifications/notify"
import { canCreateSubmissions } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { emptyDoc, isEmptyDoc, isRichTextDoc } from "@/lib/rich-text/doc"
import {
  EMAIL_HTML_MAX,
  EMAIL_SUBJECT_MAX,
  draftFilePath,
  fileProblem,
  isContentType,
  isFileType,
  safeFileName,
} from "@/lib/submissions/content"
import { isEditable, type ContentType } from "@/lib/submissions/labels"
import { sourceText, type Source, type SourceText } from "@/lib/submissions/source-text"
import {
  isUuid,
  parseNewSubmission,
  parseNote,
  type NewSubmissionFieldErrors,
} from "@/lib/submissions/validate"
import type { Json } from "@/lib/supabase/database.types"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

// Every write goes through the person's own Supabase client, so the database's
// access rules decide what they may do. The service role only writes the audit log.

export type NewSubmissionState = {
  fieldErrors?: NewSubmissionFieldErrors
  error?: string
  values?: { title: string; product: string; channel: string; contentType: string }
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
    contentType: String(formData.get("contentType") ?? "rich_text"),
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
  const contentType: ContentType = isContentType(values.contentType) ? values.contentType : "rich_text"

  const supabase = await createClient()
  const { data: submission, error } = await supabase
    .from("submissions")
    .insert({
      workspace_id: workspaceId,
      title,
      content_type: contentType,
      product,
      channel,
      submitted_by: user.id,
    })
    .select("id")
    .single()
  if (error || !submission) {
    return { values, error: "We couldn’t create the draft. Check you’re in this workspace and try again." }
  }

  // The working copy starts empty; autosave (or the page, email or file) fills it in.
  await supabase
    .from("submission_drafts")
    .insert({ submission_id: submission.id, rich_text: contentType === "rich_text" ? (emptyDoc() as Json) : null })

  await recordAudit({
    action: "submission.created",
    actorId: user.id,
    workspaceId,
    submissionId: submission.id,
    metadata: { title, content_type: contentType, product, channel },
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

  await checkAfterSending(submissionId, versionId, user.id)
  refresh()
  return { ok: true }
}

/**
 * Sending doesn't wait for the check. The check is recorded as running before this returns
 * (so approval waits for it and the page shows "Checking…"); the rules and Claude run after
 * the writer has their answer. If the server stops partway, the check counts as stopped after
 * 10 minutes (`lib/checks/stale.ts`).
 */
async function checkAfterSending(submissionId: string, versionId: string, actorId: string) {
  const started = await startVersionCheck(submissionId, versionId)
  after(async () => {
    await notifyVersionSent(submissionId, versionId, actorId)
    await finishVersionCheck(started)
  })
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

// ---------------------------------------------------------------------------
// Web page, email, PDF and image submissions
// ---------------------------------------------------------------------------

type Supabase = Awaited<ReturnType<typeof createClient>>

const BUCKET = "submission-files"

/** The submission and its working copy, as this person may see them. */
async function loadDraft(supabase: Supabase, submissionId: string) {
  const { data } = await supabase
    .from("submissions")
    .select(
      `id, workspace_id, status, content_type,
       draft:submission_drafts(source_url, email_subject, email_html, file_path, file_name, file_mime, file_size, extracted_text, updated_at)`,
    )
    .eq("id", submissionId)
    .maybeSingle()
  if (!data) return null
  const draft = data.draft ?? {
    source_url: null,
    email_subject: null,
    email_html: null,
    file_path: null,
    file_name: null,
    file_mime: null,
    file_size: null,
    extracted_text: null,
    updated_at: null,
  }
  const source: Source = { content_type: data.content_type, ...draft }
  return { ...data, draft, source }
}

type LoadedDraft = NonNullable<Awaited<ReturnType<typeof loadDraft>>>

/**
 * The draft's words: the ones already read, or read now and kept with the draft. Kept only if
 * the draft hasn't changed while they were being read. `again` reads a web page afresh.
 */
async function draftWords(supabase: Supabase, loaded: LoadedDraft, again = false): Promise<SourceText> {
  if (!again && loaded.draft.extracted_text !== null) return { ok: true, text: loaded.draft.extracted_text }
  const read = await sourceText(loaded.source, downloader(supabase))
  if (!read.ok || !loaded.draft.updated_at) return read
  const { error } = await createAdminClient()
    .from("submission_drafts")
    .update({ extracted_text: read.text })
    .eq("submission_id", loaded.id)
    .eq("updated_at", loaded.draft.updated_at)
  if (error) console.error("couldn't keep the draft's words", loaded.id, error.message)
  return read
}

export type WordsResult = { ok: true; text: string } | { ok: false; error: string }

/**
 * Reads the words in the draft's web page, email, PDF or image as soon as it's added, so the
 * writer sees them, and Check and Send don't read them again. `again` re-reads a web page.
 */
export async function readDraftWords(submissionId: string, again = false): Promise<WordsResult> {
  await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }
  const supabase = await createClient()
  const loaded = await loadDraft(supabase, submissionId)
  if (!loaded) return { ok: false, error: "This draft can’t be found." }
  if (!isEditable(loaded.status)) return { ok: false, error: "This was sent for review, so it can’t be edited now." }
  if (loaded.content_type === "rich_text") return { ok: false, error: "There’s nothing to read here." }
  return draftWords(supabase, loaded, again === true)
}

function downloader(supabase: Supabase) {
  return async (path: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).download(path)
    if (error || !data) return null
    return new Uint8Array(await data.arrayBuffer())
  }
}

export type SourceInput =
  | { kind: "url"; sourceUrl: string }
  | { kind: "email"; subject: string; html: string }

/** Saves the web address, or the email's subject and HTML, as the working copy. */
export async function saveDraftSource(submissionId: string, input: SourceInput): Promise<SaveResult> {
  await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }

  let row: { source_url?: string | null; email_subject?: string | null; email_html?: string | null }
  if (input?.kind === "url") {
    const raw = String(input.sourceUrl ?? "").trim()
    if (!raw) row = { source_url: null }
    else {
      const checked = isAllowedUrl(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`)
      if (!checked.ok) return { ok: false, error: checked.error }
      row = { source_url: checked.url.toString() }
    }
  } else if (input?.kind === "email") {
    const subject = String(input.subject ?? "").trim()
    const html = String(input.html ?? "")
    if (subject.length > EMAIL_SUBJECT_MAX) return { ok: false, error: `Keep the subject under ${EMAIL_SUBJECT_MAX} characters.` }
    if (html.length > EMAIL_HTML_MAX) return { ok: false, error: "This email is too large. Remove big inline images and try again." }
    row = { email_subject: subject || null, email_html: html.trim() ? html : null }
  } else {
    return { ok: false, error: "Couldn’t save. Try again." }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("submission_drafts")
    .update(row)
    .eq("submission_id", submissionId)
    .select("updated_at")
    .maybeSingle()
  if (error || !data) {
    const locked = await isLocked(supabase, submissionId)
    return locked
      ? { ok: false, locked: true, error: "This was sent for review, so it can’t be edited now." }
      : { ok: false, error: "Couldn’t save. Try again." }
  }
  return { ok: true, savedAt: data.updated_at }
}

/**
 * After the browser uploads a PDF or image into the draft's folder: checks the file is there
 * and is the right kind, then makes it the working copy.
 */
export async function setDraftFile(
  submissionId: string,
  file: { name: string; type: string; size: number },
): Promise<SaveResult> {
  await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }

  const supabase = await createClient()
  const loaded = await loadDraft(supabase, submissionId)
  if (!loaded) return { ok: false, error: "This draft can’t be found." }
  if (!isEditable(loaded.status)) return { ok: false, locked: true, error: "This was sent for review, so it can’t be edited now." }
  if (!isFileType(loaded.content_type)) return { ok: false, error: "This submission doesn’t take a file." }
  const problem = fileProblem(loaded.content_type, file)
  if (problem) return { ok: false, error: problem }

  const name = safeFileName(file.name)
  const path = draftFilePath(loaded.workspace_id, submissionId, name)
  // The upload must really be there, at the path we expect, with the size we were told.
  const { data: listed } = await supabase.storage
    .from(BUCKET)
    .list(`${loaded.workspace_id}/${submissionId}/draft`, { search: name })
  const object = listed?.find((o) => o.name === name)
  const size = (object?.metadata as { size?: number } | undefined)?.size
  if (!object || (typeof size === "number" && size !== file.size)) {
    return { ok: false, error: "The upload didn’t finish. Try again." }
  }

  const { data, error } = await supabase
    .from("submission_drafts")
    .update({ file_path: path, file_name: name, file_mime: file.type, file_size: file.size, extracted_text: null })
    .eq("submission_id", submissionId)
    .select("updated_at")
    .maybeSingle()
  if (error || !data) return { ok: false, error: "Couldn’t save the file. Try again." }

  // The draft folder only needs the current file.
  const old = loaded.draft.file_path
  if (old && old !== path && old.includes("/draft/")) await supabase.storage.from(BUCKET).remove([old])
  return { ok: true, savedAt: data.updated_at }
}

export type SourceCheckResult =
  | { ok: true; flags: FlagView[]; checkedAt: string; aiFinished: boolean; text: string }
  | { ok: false; error: string }

/** "Check for issues" for a web page, email, PDF or image: reads its words, then checks them. */
export async function checkDraftSource(submissionId: string): Promise<SourceCheckResult> {
  await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }

  const supabase = await createClient()
  const loaded = await loadDraft(supabase, submissionId)
  if (!loaded) return { ok: false, error: "This draft can’t be found." }
  if (!isEditable(loaded.status)) return { ok: false, error: "This was sent for review, so there’s nothing to check here." }

  const read = await draftWords(supabase, loaded)
  if (!read.ok) return read
  try {
    const { findings, checkedAt, aiFinished } = await checkDraftText(submissionId, read.text)
    const ids = [...new Set(findings.map((f) => f.ruleId))]
    const { data: rules } = ids.length
      ? await supabase.from("rules").select("id, title, severity, regulation, citation").in("id", ids)
      : { data: [] as RuleInfo[] }
    const byId = new Map((rules ?? []).map((r) => [r.id, r]))
    return { ok: true, flags: findingsToFlags(findings, byId), checkedAt, aiFinished, text: read.text }
  } catch (error) {
    console.error("draft check failed", submissionId, error)
    return { ok: false, error: "Couldn’t check it just now. Try again." }
  }
}

/**
 * Sends a web page, email, PDF or image for review, with the words already read from it. A
 * file is copied into the new version's own folder, so the version always shows exactly what
 * was checked. The check runs after this returns.
 */
export async function submitSource(submissionId: string, note: unknown): Promise<SubmitResult> {
  const user = await getCurrentUser()
  if (!isUuid(submissionId)) return { ok: false, error: "This draft can’t be found." }
  const parsedNote = parseNote(note)
  if (!parsedNote.ok) return { ok: false, error: parsedNote.error }

  const supabase = await createClient()
  const loaded = await loadDraft(supabase, submissionId)
  if (!loaded) return { ok: false, error: "This draft can’t be found." }
  if (!isEditable(loaded.status)) return { ok: false, error: "This was already sent for review." }
  if (loaded.content_type === "rich_text") return { ok: false, error: "Couldn’t send it. Try again." }

  // Usually read when the content was added; read now if not.
  const read = await draftWords(supabase, loaded)
  if (!read.ok) return read

  const admin = createAdminClient()
  const versionId = randomUUID()
  const { file_path: from, file_name: name } = loaded.draft
  if (isFileType(loaded.content_type) && from && name) {
    const to = `${loaded.workspace_id}/${submissionId}/${versionId}/${name}`
    const { error: copyError } = await admin.storage.from(BUCKET).copy(from, to)
    const { data: listed } = await admin.storage
      .from(BUCKET)
      .list(`${loaded.workspace_id}/${submissionId}/${versionId}`, { search: name })
    if (copyError || !listed?.some((o) => o.name === name)) {
      console.error("couldn't copy the file into the version", submissionId, copyError?.message)
      return { ok: false, error: "Couldn’t send it. Try again." }
    }
  }

  const { data: newId, error } = await supabase.rpc("submit_draft", {
    p_submission_id: submissionId,
    p_note: parsedNote.note ?? undefined,
    p_version_id: versionId,
  })
  if (error || !newId) {
    return {
      ok: false,
      error:
        error?.code === "23514" && error.message.includes("only a draft")
          ? "This was already sent for review."
          : "Couldn’t send it. Try again.",
    }
  }

  // The words that were checked belong to the version; set once, by the server.
  const { error: textError } = await admin
    .from("submission_versions")
    .update({ extracted_text: read.text, position_map: { kind: "text" } })
    .eq("id", newId)
  if (textError) console.error("couldn't store the version's text", newId, textError.message)

  const { data: version } = await supabase
    .from("submission_versions")
    .select("version_number")
    .eq("id", newId)
    .single()

  await recordAudit({
    action: version?.version_number === 1 ? "submission.submitted" : "submission.version_created",
    actorId: user.id,
    workspaceId: loaded.workspace_id,
    submissionId,
    versionId: newId,
    metadata: { version_number: version?.version_number ?? null, note: parsedNote.note },
  })

  await checkAfterSending(submissionId, newId, user.id)
  refresh()
  return { ok: true }
}
