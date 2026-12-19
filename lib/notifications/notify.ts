import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"

import {
  assignedMessage,
  commentMessage,
  decisionMessage,
  prepareNotifications,
  submissionPath,
  versionSentMessage,
  type Decision,
  type NotificationRow,
} from "./messages"

// Writes notifications (ARCHITECTURE.md §11). Only the server may insert them, so this uses
// the service-role client, called after the person's own client has made the change. Nothing
// here throws: a notification that fails to send is logged and the action carries on.

type Admin = ReturnType<typeof createAdminClient>
type Insert = (rows: { user_id: string; title: string; body: string; url: string }[]) => Promise<{
  error: { message: string } | null
}>

const insertWithAdmin: Insert = async (rows) => {
  const { error } = await createAdminClient().from("notifications").insert(rows)
  return { error }
}

/**
 * Sends each row, skipping the person who acted and duplicates. `insert` is replaceable in
 * tests; by default it writes with the service role.
 */
export async function notify(
  rows: NotificationRow[],
  actorId: string | null,
  insert: Insert = insertWithAdmin,
): Promise<number> {
  try {
    const prepared = prepareNotifications(rows, actorId)
    if (prepared.length === 0) return 0
    const { error } = await insert(
      prepared.map((r) => ({ user_id: r.userId, title: r.title, body: r.body, url: r.url })),
    )
    if (error) {
      console.error("notification write failed", error.message)
      return 0
    }
    return prepared.length
  } catch (error) {
    console.error("notification write failed", error instanceof Error ? error.message : error)
    return 0
  }
}

/** Runs an event helper, logging instead of throwing. */
async function safely(label: string, run: () => Promise<void>) {
  try {
    await run()
  } catch (error) {
    console.error(`notification (${label}) failed`, error instanceof Error ? error.message : error)
  }
}

async function personName(admin: Admin, userId: string | null): Promise<string> {
  if (!userId) return "Someone"
  const { data } = await admin.from("profiles").select("full_name, email").eq("id", userId).maybeSingle()
  return data?.full_name?.trim() || data?.email || "Someone"
}

async function submission(admin: Admin, submissionId: string) {
  const { data } = await admin
    .from("submissions")
    .select("id, title, assignee_id, submitted_by")
    .eq("id", submissionId)
    .maybeSingle()
  return data
}

/** "Assigned to you": tells the new assignee, unless they assigned it to themselves. */
export async function notifyAssigned(submissionId: string, assigneeId: string, actorId: string | null) {
  if (assigneeId === actorId) return
  await safely("assigned", async () => {
    const admin = createAdminClient()
    const [s, actor] = await Promise.all([submission(admin, submissionId), personName(admin, actorId)])
    if (!s) return
    const message = assignedMessage(actor, s.title)
    await notify([{ userId: assigneeId, ...message, url: submissionPath(s.id) }], actorId)
  })
}

/** A version was sent for review: tells the submission's reviewer, if it has one. */
export async function notifyVersionSent(submissionId: string, versionId: string, actorId: string | null) {
  await safely("version sent", async () => {
    const admin = createAdminClient()
    const [s, version, actor] = await Promise.all([
      submission(admin, submissionId),
      admin
        .from("submission_versions")
        .select("version_number")
        .eq("id", versionId)
        .eq("submission_id", submissionId)
        .maybeSingle()
        .then((r) => r.data),
      personName(admin, actorId),
    ])
    if (!s?.assignee_id || !version) return
    const message = versionSentMessage(actor, s.title, version.version_number)
    await notify([{ userId: s.assignee_id, ...message, url: submissionPath(s.id) }], actorId)
  })
}

/**
 * A decision was recorded: tells the person who sent the submission. For changes requested,
 * the issue count defaults to the confirmed flags being sent back.
 */
export async function notifyDecision(
  submissionId: string,
  decision: Decision,
  actorId: string | null,
  issueCount?: number,
) {
  await safely("decision", async () => {
    const admin = createAdminClient()
    const [s, actor] = await Promise.all([submission(admin, submissionId), personName(admin, actorId)])
    if (!s) return
    let count = issueCount
    if (count === undefined && decision === "changes_requested") {
      const { count: confirmed } = await admin
        .from("flags")
        .select("id", { count: "exact", head: true })
        .eq("submission_id", submissionId)
        .eq("status", "confirmed")
      count = confirmed ?? undefined
    }
    const message = decisionMessage(actor, s.title, decision, count)
    await notify([{ userId: s.submitted_by, ...message, url: submissionPath(s.id) }], actorId)
  })
}

/**
 * A reply on a flag: tells everyone earlier in that thread, plus the person who sent the
 * submission and its reviewer. The person replying is skipped.
 */
export async function notifyComment(flagId: string, commentId: string, actorId: string | null) {
  await safely("comment", async () => {
    const admin = createAdminClient()
    const { data: flag } = await admin.from("flags").select("id, submission_id").eq("id", flagId).maybeSingle()
    if (!flag) return
    const [s, actor, { data: thread }] = await Promise.all([
      submission(admin, flag.submission_id),
      personName(admin, actorId),
      admin.from("flag_comments").select("author_id").eq("flag_id", flagId).neq("id", commentId),
    ])
    if (!s) return
    const recipients = [
      ...(thread ?? []).map((c) => c.author_id),
      s.submitted_by,
      ...(s.assignee_id ? [s.assignee_id] : []),
    ]
    const message = commentMessage(actor, s.title)
    const url = submissionPath(s.id)
    await notify(
      recipients.map((userId) => ({ userId, ...message, url })),
      actorId,
    )
  })
}
