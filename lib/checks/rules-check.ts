import "server-only"

import { recordAudits } from "@/lib/audit"
import { extractText, isRichTextDoc } from "@/lib/rich-text/doc"
import { rulesFor, runRules, type Finding, type ProductTerms, type Rule, type Scope } from "@/lib/rules/engine"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Json } from "@/lib/supabase/database.types"

// Stage 1 of the check pipeline (ARCHITECTURE.md §4). The server runs it with the service
// role: check runs, flags from rules, extracted text and the audit log are server-only writes.
// Callers check the person's access with their own client first.

type Admin = ReturnType<typeof createAdminClient>

const RULE_COLUMNS =
  "id, title, description, suggested_fix, severity, kind, params, products, channels, content_types, workspace_kinds, active"

async function loadRules(admin: Admin, product: Scope["product"]) {
  const [{ data: rules, error }, { data: terms }] = await Promise.all([
    admin.from("rules").select(RULE_COLUMNS).eq("active", true),
    admin.from("product_terms").select("terms").eq("product", product).maybeSingle(),
  ])
  if (error) throw new Error(`couldn't load rules: ${error.message}`)
  return { rules: (rules ?? []) as Rule[], terms: (terms?.terms ?? null) as ProductTerms | null }
}

async function loadScope(admin: Admin, submissionId: string) {
  const { data, error } = await admin
    .from("submissions")
    .select("workspace_id, product, channel, content_type, workspace:workspaces!submissions_workspace_id_fkey(kind)")
    .eq("id", submissionId)
    .single()
  if (error || !data?.workspace) throw new Error(`submission not found: ${submissionId}`)
  const scope: Scope = {
    product: data.product,
    channel: data.channel,
    contentType: data.content_type,
    workspaceKind: data.workspace.kind,
  }
  return { workspaceId: data.workspace_id, scope }
}

/**
 * Checks a version that was just sent for review: stores its text and positions, runs the
 * rules, writes a flag for each finding, and refreshes the risk score. Never throws: a
 * failure is recorded on the check run and the submission stays reviewable.
 */
export async function checkVersionWithRules(submissionId: string, versionId: string) {
  const admin = createAdminClient()
  let runId: string | null = null
  let workspaceId: string | null = null

  try {
    const loaded = await loadScope(admin, submissionId)
    workspaceId = loaded.workspaceId
    const { scope } = loaded

    const { data: version, error: versionError } = await admin
      .from("submission_versions")
      .select("rich_text, extracted_text")
      .eq("id", versionId)
      .single()
    if (versionError || !version) throw new Error("version not found")

    const doc = isRichTextDoc(version.rich_text) ? version.rich_text : null
    const { text, segments } = doc ? extractText(doc) : { text: version.extracted_text ?? "", segments: [] }
    if (version.extracted_text === null) {
      const { error } = await admin
        .from("submission_versions")
        .update({ extracted_text: text, position_map: { kind: "rich_text", segments } })
        .eq("id", versionId)
      if (error) throw new Error(`couldn't store text: ${error.message}`)
    }

    const { rules, terms } = await loadRules(admin, scope.product)
    const { data: run, error: runError } = await admin
      .from("check_runs")
      .insert({
        submission_id: submissionId,
        version_id: versionId,
        scope: "version",
        stage: "rules",
        status: "running",
        started_at: new Date().toISOString(),
        rules_snapshot: snapshot(rules, scope, terms),
      })
      .select("id")
      .single()
    if (runError || !run) throw new Error(`couldn't start check: ${runError?.message}`)
    runId = run.id

    const findings = runRules(text, rules, scope, terms)
    const flags = findings.map((f) => ({ id: crypto.randomUUID(), finding: f }))

    if (flags.length > 0) {
      const { error: flagError } = await admin.from("flags").insert(
        flags.map(({ id, finding }) => ({
          id,
          submission_id: submissionId,
          rule_id: finding.ruleId,
          explanation: finding.explanation,
          suggested_fix: finding.suggestedFix,
          source: "rule" as const,
        })),
      )
      if (flagError) throw new Error(`couldn't save flags: ${flagError.message}`)

      const { error: occurrenceError } = await admin.from("flag_occurrences").insert(
        flags.map(({ id, finding }) => ({
          flag_id: id,
          version_id: versionId,
          quoted_text: finding.quote,
          location:
            finding.start === null
              ? null
              : { type: "text", field: "body", start: finding.start, end: finding.end },
          match_kind: "new" as const,
        })),
      )
      if (occurrenceError) throw new Error(`couldn't save flag places: ${occurrenceError.message}`)
    }

    await admin
      .from("check_runs")
      .update({ status: "done", finished_at: new Date().toISOString() })
      .eq("id", runId)
    await admin.rpc("refresh_risk_score", { p_submission_id: submissionId })

    await recordAudits([
      {
        action: "check.completed",
        actorId: null,
        workspaceId,
        submissionId,
        versionId,
        metadata: { stage: "rules", check_run_id: runId, flags: flags.length },
      },
      ...flags.map(({ id, finding }) => ({
        action: "flag.created" as const,
        actorId: null,
        workspaceId: workspaceId!,
        submissionId,
        versionId,
        flagId: id,
        metadata: { rule_id: finding.ruleId, source: "rule", quote: finding.quote },
      })),
    ])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error("rules check failed", submissionId, message)
    if (runId) {
      await admin
        .from("check_runs")
        .update({ status: "failed", error: message, finished_at: new Date().toISOString() })
        .eq("id", runId)
    }
    if (workspaceId) {
      await recordAudits([
        {
          action: "check.failed",
          actorId: null,
          workspaceId,
          submissionId,
          versionId,
          metadata: { stage: "rules", error: message },
        },
      ])
    }
  }
}

export type DraftCheck = { findings: Finding[]; checkedAt: string }

/**
 * "Check for issues" on a draft: the same rules, results kept only on the draft's check run
 * (overwritten each time), never turned into flags or audited.
 */
export async function checkDraftWithRules(submissionId: string, doc: unknown): Promise<DraftCheck> {
  const admin = createAdminClient()
  const { scope } = await loadScope(admin, submissionId)
  const text = isRichTextDoc(doc) ? extractText(doc).text : ""
  const { rules, terms } = await loadRules(admin, scope.product)
  const findings = runRules(text, rules, scope, terms)
  const checkedAt = new Date().toISOString()

  const result = { findings, checked_at: checkedAt } as unknown as Json
  const row = {
    status: "done" as const,
    draft_result: result,
    rules_snapshot: snapshot(rules, scope, terms),
    started_at: checkedAt,
    finished_at: checkedAt,
  }
  const { data: existing } = await admin
    .from("check_runs")
    .select("id")
    .eq("submission_id", submissionId)
    .eq("scope", "draft")
    .eq("stage", "rules")
    .maybeSingle()
  if (existing) await admin.from("check_runs").update(row).eq("id", existing.id)
  else await admin.from("check_runs").insert({ submission_id: submissionId, scope: "draft", stage: "rules", ...row })

  return { findings, checkedAt }
}

/** What a check ran with, so its result can be reproduced or compared later. */
function snapshot(rules: Rule[], scope: Scope, terms: ProductTerms | null): Json {
  return { scope, rules: rulesFor(rules, scope), terms } as unknown as Json
}
