"use server"

import { refresh } from "next/cache"

import { recordAudit } from "@/lib/audit"
import { canManageRules } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import {
  draftParams,
  isEditableKind,
  parseRuleDraft,
  ruleIdFromTitle,
  type RuleErrors,
} from "@/lib/rules/form"
import type { Database, Json } from "@/lib/supabase/database.types"
import { createClient } from "@/lib/supabase/server"

// Each action re-checks the caller, then writes with their own Supabase client: the
// database's access rules (compliance managers only) have the final say.

export type RuleResult =
  | { ok: true; id: string }
  | { ok: false; error?: string; errors?: RuleErrors }

const NOT_ALLOWED = { ok: false, error: "Only compliance managers can change rules." } as const
const SOMETHING_ELSE = "REVIEWER_OTHER"

/** JSON with object keys sorted, so stored and new values compare equal whatever their key order. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )
}

async function manager() {
  const user = await getCurrentUser()
  return canManageRules(user.role) ? user : null
}

/** Adds a rule. From a suggested rule, `sourceFlagIds` records the "Something else" flags it came from. */
export async function createRule(input: unknown): Promise<RuleResult> {
  const user = await manager()
  if (!user) return NOT_ALLOWED
  const parsed = parseRuleDraft(input)
  if (!parsed.ok) return { ok: false, errors: parsed.errors }
  const draft = parsed.draft

  const supabase = await createClient()
  const [{ data: ids }, { data: sources }] = await Promise.all([
    supabase.from("rules").select("id"),
    draft.sourceFlagIds.length
      ? supabase.from("flags").select("id").in("id", draft.sourceFlagIds).eq("rule_id", SOMETHING_ELSE)
      : Promise.resolve({ data: [] as { id: string }[] }),
  ])
  const id = ruleIdFromTitle(draft.title, (ids ?? []).map((r) => r.id))
  const row = {
    id,
    title: draft.title,
    regulation: draft.regulation,
    citation: draft.citation || null,
    description: draft.description,
    suggested_fix: draft.suggestedFix || null,
    severity: draft.severity,
    kind: draft.kind,
    params: draftParams(draft),
    products: draft.products,
    channels: draft.channels,
    workspace_kinds: draft.workspaceKinds,
    source_flag_ids: (sources ?? []).map((f) => f.id),
  }
  const { error } = await supabase.from("rules").insert(row)
  if (error) {
    if (error.code === "42501") return NOT_ALLOWED
    if (error.code === "23505") return { ok: false, errors: { title: "A rule with this name already exists." } }
    console.error("create rule failed", error.message)
    return { ok: false, error: "The rule wasn’t saved. Try again." }
  }

  await recordAudit({
    action: "rule.created",
    actorId: user.id,
    workspaceId: null,
    after: row as unknown as Json,
    metadata: { rule_id: id, from_flags: row.source_flag_ids.length },
  })
  refresh()
  return { ok: true, id }
}

/** Edits a rule. Its id and kind never change; fixed kinds keep their settings too. */
export async function updateRule(id: string, input: unknown): Promise<RuleResult> {
  const user = await manager()
  if (!user) return NOT_ALLOWED
  const supabase = await createClient()
  const { data: rule } = await supabase.from("rules").select("*").eq("id", id).maybeSingle()
  if (!rule) return { ok: false, error: "That rule no longer exists." }

  const editable = isEditableKind(rule.kind)
  const parsed = parseRuleDraft({ ...(input as object), kind: rule.kind }, { fixedKind: !editable })
  if (!parsed.ok) return { ok: false, errors: parsed.errors }
  const draft = parsed.draft

  const next: Record<string, unknown> = {
    title: draft.title,
    regulation: draft.regulation,
    citation: draft.citation || null,
    description: draft.description,
    suggested_fix: draft.suggestedFix || null,
    severity: draft.severity,
    products: draft.products,
    channels: draft.channels,
    workspace_kinds: draft.workspaceKinds,
  }
  if (editable) next.params = draftParams(draft)

  // Only what changed goes to the database and the history.
  const current = rule as unknown as Record<string, unknown>
  const before: Record<string, unknown> = {}
  const after: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(next)) {
    if (stableJson(current[key]) !== stableJson(value)) {
      before[key] = current[key]
      after[key] = value
    }
  }
  if (Object.keys(after).length === 0) return { ok: true, id }

  const { error } = await supabase
    .from("rules")
    .update(after as Database["public"]["Tables"]["rules"]["Update"])
    .eq("id", id)
  if (error) {
    if (error.code === "42501") return NOT_ALLOWED
    console.error("update rule failed", error.message)
    return { ok: false, error: "The rule wasn’t saved. Try again." }
  }
  await recordAudit({
    action: "rule.updated",
    actorId: user.id,
    workspaceId: null,
    before: before as Json,
    after: after as Json,
    metadata: { rule_id: id },
  })
  refresh()
  return { ok: true, id }
}

/** Switches a rule on or off. Rules are never deleted, so old flags keep their rule. */
export async function setRuleActive(id: string, active: boolean): Promise<RuleResult> {
  const user = await manager()
  if (!user) return NOT_ALLOWED
  const supabase = await createClient()
  const { data, error } = await supabase.from("rules").update({ active }).eq("id", id).select("id")
  if (error || !data?.length) {
    if (error?.code === "42501") return NOT_ALLOWED
    return { ok: false, error: "That didn’t work. Try again." }
  }
  await recordAudit({
    action: "rule.updated",
    actorId: user.id,
    workspaceId: null,
    before: { active: !active },
    after: { active },
    metadata: { rule_id: id },
  })
  refresh()
  return { ok: true, id }
}
