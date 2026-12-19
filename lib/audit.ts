import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import type { Json } from "@/lib/supabase/database.types"

/** Action names from DATA_MODEL.md (audit_events). */
export type AuditAction =
  | "submission.created"
  | "submission.submitted"
  | "submission.version_created"
  | "submission.deleted_draft"
  | "check.completed"
  | "check.failed"
  | "check.retried"
  | "flag.created"
  | "flag.confirmed"
  | "flag.dismissed"
  | "flag.reopened"
  | "flag.outdated"
  | "flag.comment_added"
  | "flag.wording_changed"
  | "submission.claimed"
  | "submission.assigned"
  | "review.changes_requested"
  | "review.approved"
  | "review.rejected"
  | "rule.created"
  | "rule.updated"
  | "product_terms.updated"

export type AuditEvent = {
  action: AuditAction
  /** Null for the system (e.g. the rule engine). */
  actorId: string | null
  /** Null for changes that belong to no workspace (rules, product terms). */
  workspaceId: string | null
  submissionId?: string
  versionId?: string
  flagId?: string
  /** For edits: the changed fields before and after. */
  before?: Json
  after?: Json
  metadata?: Json
}

/**
 * Appends to the audit log. Only the server can write it (the table is
 * append-only and closed to signed-in users), so call this after the
 * person's own client has made the change. A failed write is logged, not
 * thrown: the change itself has already happened.
 */
export async function recordAudit(event: AuditEvent) {
  await recordAudits([event])
}

/** Appends several events in one write. */
export async function recordAudits(events: AuditEvent[]) {
  if (events.length === 0) return
  const { error } = await createAdminClient()
    .from("audit_events")
    .insert(
      events.map((event) => ({
        actor_id: event.actorId,
        actor_kind: event.actorId ? ("user" as const) : ("system" as const),
        action: event.action,
        workspace_id: event.workspaceId,
        submission_id: event.submissionId ?? null,
        version_id: event.versionId ?? null,
        flag_id: event.flagId ?? null,
        before: event.before ?? null,
        after: event.after ?? null,
        metadata: event.metadata ?? null,
      })),
    )
  if (error) console.error("audit write failed", events[0].action, error.message)
}
