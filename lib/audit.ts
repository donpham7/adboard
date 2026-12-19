import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import type { Json } from "@/lib/supabase/database.types"

/** Action names from DATA_MODEL.md (audit_events). */
export type AuditAction =
  | "submission.created"
  | "submission.submitted"
  | "submission.version_created"
  | "submission.deleted_draft"

type AuditEvent = {
  action: AuditAction
  actorId: string
  workspaceId: string
  submissionId?: string
  versionId?: string
  metadata?: Json
}

/**
 * Appends to the audit log. Only the server can write it (the table is
 * append-only and closed to signed-in users), so call this after the
 * person's own client has made the change. A failed write is logged, not
 * thrown: the change itself has already happened.
 */
export async function recordAudit(event: AuditEvent) {
  const { error } = await createAdminClient()
    .from("audit_events")
    .insert({
      actor_id: event.actorId,
      actor_kind: "user",
      action: event.action,
      workspace_id: event.workspaceId,
      submission_id: event.submissionId ?? null,
      version_id: event.versionId ?? null,
      metadata: event.metadata ?? null,
    })
  if (error) console.error("audit write failed", event.action, error.message)
}
