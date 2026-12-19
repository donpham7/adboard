import "server-only"

import { loadRegulations, reviewWithClaude, AI_MODEL, PROMPT_VERSION, type AiResult } from "@/lib/ai/claude"
import { applyReview, previousFromReview, type CheckFinding, type ReviewInput, type RuleContext } from "@/lib/ai/review"
import { matchByQuote, matchRuleFlags, samePlace, toOutdate, type Place, type PreviousFlag } from "@/lib/checks/carry"
import { recordAudits, type AuditEvent } from "@/lib/audit"
import { extractText, isRichTextDoc } from "@/lib/rich-text/doc"
import { rulesFor, runRules, type Finding, type ProductTerms, type Rule, type Scope } from "@/lib/rules/engine"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Json } from "@/lib/supabase/database.types"

// The check pipeline (ARCHITECTURE.md §4): extract → rules → Claude → save. The server runs
// it with the service role: check runs, flags it finds, extracted text and the audit log are
// server-only writes. Callers check the person's access with their own client first.

type Admin = ReturnType<typeof createAdminClient>
type LoadedRule = Rule & { regulation: string; citation: string | null }

const RULE_COLUMNS =
  "id, title, description, suggested_fix, severity, kind, params, products, channels, content_types, workspace_kinds, active, regulation, citation"

async function loadRules(admin: Admin, product: Scope["product"]) {
  const [{ data: rules, error }, { data: terms }] = await Promise.all([
    admin.from("rules").select(RULE_COLUMNS).eq("active", true),
    admin.from("product_terms").select("terms").eq("product", product).maybeSingle(),
  ])
  if (error) throw new Error(`couldn't load rules: ${error.message}`)
  return { rules: (rules ?? []) as LoadedRule[], terms: (terms?.terms ?? null) as ProductTerms | null }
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

/** The AI rules that apply to this ad (the same scoping as the other rules). */
function aiRulesFor(rules: LoadedRule[], scope: Scope): LoadedRule[] {
  const applies = <T>(list: T[], value: T) => list.length === 0 || list.includes(value)
  return rules.filter(
    (r) =>
      r.active &&
      r.kind === "ai" &&
      applies(r.products, scope.product) &&
      applies(r.channels, scope.channel) &&
      applies(r.content_types, scope.contentType) &&
      applies(r.workspace_kinds, scope.workspaceKind),
  )
}

const context = (r: LoadedRule): RuleContext => ({
  id: r.id,
  title: r.title,
  description: r.description,
  regulation: r.regulation,
  citation: r.citation,
})

/**
 * Claude's step: rewrites the rule findings for this ad and adds its own. On a new version it
 * also says which of the previous version's AI and reviewer flags are still there (or, if
 * Claude doesn't finish, their words decide). Never throws.
 */
async function claudeStep(
  text: string,
  scope: Scope,
  terms: ProductTerms | null,
  rules: LoadedRule[],
  findings: Finding[],
  previous: PreviousFlag[] = [],
): Promise<{ findings: CheckFinding[]; previous: (Place | "gone")[]; ai: AiResult }> {
  const byId = new Map(rules.map((r) => [r.id, r]))
  const keep = findings.map((f): CheckFinding => ({ ...f, source: "rule" }))
  const fallback = matchByQuote(previous, text)
  let input: ReviewInput
  try {
    input = {
      text,
      scope,
      terms,
      findings,
      findingRules: new Map(findings.flatMap((f) => (byId.has(f.ruleId) ? [[f.ruleId, context(byId.get(f.ruleId)!)]] : []))),
      aiRules: aiRulesFor(rules, scope).map(context),
      previousFlags: previous.map((f) => ({
        ruleId: f.ruleId,
        title: byId.get(f.ruleId)?.title ?? f.ruleId,
        quote: f.quote,
        explanation: f.explanation,
      })),
      regulations: await loadRegulations(),
    }
  } catch (e) {
    const error = `couldn't load the regulations: ${String(e)}`
    return { findings: keep, previous: fallback, ai: { ok: false, error, attempts: 0 } }
  }
  const ai = await reviewWithClaude(input)
  if (!ai.ok) return { findings: keep, previous: fallback, ai }
  const carried = previousFromReview(input, ai.output)
  // A problem Claude says is still there isn't reported twice.
  const fresh = applyReview(input, ai.output).filter(
    (f) =>
      f.source === "rule" ||
      !previous.some((p, i) => p.ruleId === f.ruleId && carried[i] !== "gone" && samePlace(carried[i] as Place, f)),
  )
  return { findings: fresh, previous: carried, ai }
}

/** The version before this one and its flags that are still in play (not outdated). */
async function loadPreviousFlags(admin: Admin, submissionId: string, versionId: string): Promise<PreviousFlag[]> {
  const { data: versions } = await admin
    .from("submission_versions")
    .select("id, version_number")
    .eq("submission_id", submissionId)
    .order("version_number", { ascending: false })
  const at = (versions ?? []).findIndex((v) => v.id === versionId)
  const before = at >= 0 ? versions![at + 1] : undefined
  if (!before) return []

  const { data, error } = await admin
    .from("flags")
    .select("id, rule_id, source, status, explanation, occurrences:flag_occurrences!inner(quoted_text, version_id)")
    .eq("submission_id", submissionId)
    .neq("status", "outdated")
    .eq("occurrences.version_id", before.id)
  if (error) throw new Error(`couldn't load the previous flags: ${error.message}`)
  return (data ?? []).map((f) => ({
    id: f.id,
    ruleId: f.rule_id,
    source: f.source,
    status: f.status as PreviousFlag["status"],
    quote: f.occurrences[0]?.quoted_text ?? null,
    explanation: f.explanation,
  }))
}

/** Puts carried flags on the new version and outdates the ones that are gone. */
async function carryForward(
  admin: Admin,
  versionId: string,
  carried: { flag: PreviousFlag; place: Place }[],
  gone: PreviousFlag[],
) {
  if (carried.length > 0) {
    const { error } = await admin.from("flag_occurrences").insert(
      carried.map(({ flag, place }) => ({
        flag_id: flag.id,
        version_id: versionId,
        quoted_text: place.quote,
        location: place.start === null ? null : { type: "text", field: "body", start: place.start, end: place.end },
        match_kind: "carried" as const,
      })),
    )
    if (error) throw new Error(`couldn't carry flags forward: ${error.message}`)
  }
  const outdated = toOutdate(gone)
  if (outdated.length > 0) {
    const { error } = await admin
      .from("flags")
      .update({ status: "outdated" })
      .in(
        "id",
        outdated.map((f) => f.id),
      )
    if (error) throw new Error(`couldn't mark flags outdated: ${error.message}`)
  }
  return outdated
}

const aiColumns = (ai: AiResult) => ({
  ai_status: ai.ok ? ("done" as const) : ("failed" as const),
  attempt: Math.min(Math.max(ai.attempts, 1), 3),
  model: ai.ok ? ai.model : AI_MODEL,
  error: ai.ok ? null : ai.error,
})

async function saveFlags(
  admin: Admin,
  submissionId: string,
  versionId: string,
  findings: CheckFinding[],
): Promise<{ id: string; finding: CheckFinding }[]> {
  const flags = findings.map((finding) => ({ id: crypto.randomUUID(), finding }))
  if (flags.length === 0) return flags

  const { error: flagError } = await admin.from("flags").insert(
    flags.map(({ id, finding }) => ({
      id,
      submission_id: submissionId,
      rule_id: finding.ruleId,
      explanation: finding.explanation,
      suggested_fix: finding.suggestedFix,
      source: finding.source,
    })),
  )
  if (flagError) throw new Error(`couldn't save flags: ${flagError.message}`)

  const { error: occurrenceError } = await admin.from("flag_occurrences").insert(
    flags.map(({ id, finding }) => ({
      flag_id: id,
      version_id: versionId,
      quoted_text: finding.quote,
      location:
        finding.start === null ? null : { type: "text", field: "body", start: finding.start, end: finding.end },
      match_kind: "new" as const,
    })),
  )
  if (occurrenceError) throw new Error(`couldn't save flag places: ${occurrenceError.message}`)
  return flags
}

function flagEvents(
  flags: { id: string; finding: CheckFinding }[],
  base: { workspaceId: string; submissionId: string; versionId: string },
): AuditEvent[] {
  return flags.map(({ id, finding }) => ({
    action: "flag.created" as const,
    actorId: null,
    ...base,
    flagId: id,
    metadata: { rule_id: finding.ruleId, source: finding.source, quote: finding.quote },
  }))
}

function aiEvents(
  ai: AiResult,
  base: { workspaceId: string; submissionId: string; versionId: string },
  runId: string,
): AuditEvent[] {
  return ai.ok
    ? []
    : [
        {
          action: "check.failed",
          actorId: null,
          ...base,
          metadata: { part: "ai", check_run_id: runId, attempts: ai.attempts, error: ai.error },
        },
      ]
}

/** A version check that has started: recorded as running, so approval waits for it. */
export type StartedCheck =
  | {
      ok: true
      submissionId: string
      versionId: string
      workspaceId: string
      runId: string
      text: string
      scope: Awaited<ReturnType<typeof loadScope>>["scope"]
      rules: Awaited<ReturnType<typeof loadRules>>["rules"]
      terms: Awaited<ReturnType<typeof loadRules>>["terms"]
    }
  | { ok: false }

/**
 * Checks a version that was just sent for review: stores its text and positions, runs the
 * rules and Claude, writes a flag for each finding, and refreshes the risk score. Never
 * throws: a failure is recorded on the check run and the submission stays reviewable. If
 * Claude doesn't finish, the rule flags are still saved with each rule's general wording.
 */
export async function checkVersion(submissionId: string, versionId: string) {
  await finishVersionCheck(await startVersionCheck(submissionId, versionId))
}

/**
 * The quick first half of a version check, done before Send returns: stores the version's
 * text and records the check as running. The rest (`finishVersionCheck`) runs after.
 */
export async function startVersionCheck(submissionId: string, versionId: string): Promise<StartedCheck> {
  const admin = createAdminClient()
  let workspaceId: string | null = null
  let runId: string | null = null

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
        status: "running",
        ai_status: "running",
        model: AI_MODEL,
        prompt_version: PROMPT_VERSION,
        started_at: new Date().toISOString(),
        rules_snapshot: snapshot(rules, scope, terms),
      })
      .select("id")
      .single()
    if (runError || !run) throw new Error(`couldn't start check: ${runError?.message}`)
    runId = run.id
    return { ok: true, submissionId, versionId, workspaceId: loaded.workspaceId, runId: run.id, text, scope, rules, terms }
  } catch (error) {
    await checkFailed(admin, { submissionId, versionId, workspaceId, runId }, error)
    return { ok: false }
  }
}

/** The slow second half of a version check: rules, Claude, flags and the risk score. */
export async function finishVersionCheck(check: StartedCheck) {
  if (!check.ok) return
  const admin = createAdminClient()
  const { submissionId, versionId, workspaceId, runId, text, scope, rules, terms } = check

  try {
    // Carry-forward: rule flags match on rule and words; Claude judges the AI and reviewer flags.
    const previous = await loadPreviousFlags(admin, submissionId, versionId)
    const byRules = matchRuleFlags(
      previous.filter((f) => f.source === "rule"),
      runRules(text, rules, scope, terms),
    )
    const others = previous.filter((f) => f.source !== "rule")
    const { findings, previous: decided, ai } = await claudeStep(text, scope, terms, rules, byRules.remaining, others)

    const carried = [
      ...byRules.carried.map(({ flag, finding }) => ({ flag, place: finding as Place })),
      ...others.flatMap((flag, i) => (decided[i] === "gone" ? [] : [{ flag, place: decided[i] as Place }])),
    ]
    const gone = [...byRules.gone, ...others.filter((_, i) => decided[i] === "gone")]
    const outdated = await carryForward(admin, versionId, carried, gone)
    const flags = await saveFlags(admin, submissionId, versionId, findings)

    await admin
      .from("check_runs")
      .update({ status: "done", ...aiColumns(ai), finished_at: new Date().toISOString() })
      .eq("id", runId)
    await admin.rpc("refresh_risk_score", { p_submission_id: submissionId })

    const base = { workspaceId, submissionId, versionId }
    await recordAudits([
      {
        action: "check.completed",
        actorId: null,
        ...base,
        metadata: {
          check_run_id: runId,
          flags: flags.length,
          carried: carried.length,
          outdated: outdated.length,
          ai: ai.ok ? "done" : "failed",
          model: ai.ok ? ai.model : AI_MODEL,
          prompt_version: PROMPT_VERSION,
        },
      },
      ...aiEvents(ai, base, runId),
      ...flagEvents(flags, base),
      ...outdated.map((f) => ({
        action: "flag.outdated" as const,
        actorId: null,
        ...base,
        flagId: f.id,
        metadata: { rule_id: f.ruleId, was: f.status },
      })),
    ])
  } catch (error) {
    await checkFailed(admin, { submissionId, versionId, workspaceId, runId }, error)
  }
}

/** Records a check that broke: the run is marked failed and the audit log says why. */
async function checkFailed(
  admin: Admin,
  at: { submissionId: string; versionId: string; workspaceId: string | null; runId: string | null },
  error: unknown,
) {
  const message = error instanceof Error ? error.message : String(error)
  console.error("check failed", at.submissionId, message)
  if (at.runId) {
    await admin
      .from("check_runs")
      .update({ status: "failed", ai_status: "failed", error: message, finished_at: new Date().toISOString() })
      .eq("id", at.runId)
  }
  if (at.workspaceId) {
    await recordAudits([
      {
        action: "check.failed",
        actorId: null,
        workspaceId: at.workspaceId,
        submissionId: at.submissionId,
        versionId: at.versionId,
        metadata: { error: message },
      },
    ])
  }
}

export type RetryOutcome = "done" | "failed" | "not_needed"

/**
 * "Try again" after the AI check didn't finish: runs only the Claude step on the version's
 * rule flags, rewrites their wording, and adds Claude's own flags. The run shows as checking
 * meanwhile, so approval waits for it. `actorId` is the person who asked.
 */
export async function retryAiCheck(submissionId: string, versionId: string, actorId: string): Promise<RetryOutcome> {
  const admin = createAdminClient()

  // Claim the run: only one retry at a time, and only for a run whose AI check failed.
  const { data: run } = await admin
    .from("check_runs")
    .update({ status: "running", ai_status: "running", error: null, finished_at: null, started_at: new Date().toISOString() })
    .eq("version_id", versionId)
    .eq("scope", "version")
    .eq("status", "done")
    .eq("ai_status", "failed")
    .select("id")
    .maybeSingle()
  if (!run) return "not_needed"

  const { workspaceId, scope } = await loadScope(admin, submissionId)
  const base = { workspaceId, submissionId, versionId }
  let ai: AiResult = { ok: false, error: "the check couldn't start", attempts: 0 }
  let created: { id: string; finding: CheckFinding }[] = []

  try {
    const [{ rules, terms }, { data: version }, { data: rows, error: flagError }] = await Promise.all([
      loadRules(admin, scope.product),
      admin.from("submission_versions").select("extracted_text").eq("id", versionId).single(),
      admin
        .from("flags")
        .select("id, rule_id, explanation, suggested_fix, suggested_fix_by, status, occurrences:flag_occurrences!inner(quoted_text, location, version_id)")
        .eq("submission_id", submissionId)
        .eq("source", "rule")
        .eq("occurrences.version_id", versionId),
    ])
    if (flagError) throw new Error(`couldn't load flags: ${flagError.message}`)
    const text = version?.extracted_text ?? ""

    // The version's rule flags, in the same shape the rules produce.
    const ruleFlags = (rows ?? []).map((f) => {
      const here = f.occurrences[0]
      const location = here?.location as { start?: number; end?: number } | null
      const finding: Finding = {
        ruleId: f.rule_id,
        start: location?.start ?? null,
        end: location?.end ?? null,
        quote: here?.quoted_text ?? null,
        explanation: f.explanation,
        suggestedFix: f.suggested_fix,
      }
      return { id: f.id, status: f.status, reviewerWording: f.suggested_fix_by !== null, finding }
    })

    const step = await claudeStep(text, scope, terms, rules, ruleFlags.map((f) => f.finding))
    ai = step.ai
    if (ai.ok) {
      // Better wording for rule flags nobody has acted on yet.
      const rewritten = step.findings.filter((f) => f.source === "rule")
      await Promise.all(
        ruleFlags.map((f, i) =>
          f.status === "open"
            ? admin
                .from("flags")
                .update({
                  explanation: rewritten[i].explanation,
                  // A reviewer's own wording stays.
                  ...(f.reviewerWording ? {} : { suggested_fix: rewritten[i].suggestedFix }),
                })
                .eq("id", f.id)
                .eq("status", "open")
            : null,
        ),
      )
      // Skip problems already flagged here (carried AI flags, or ones a reviewer added).
      const { data: others } = await admin
        .from("flags")
        .select("rule_id, occurrences:flag_occurrences!inner(location, version_id)")
        .eq("submission_id", submissionId)
        .neq("source", "rule")
        .eq("occurrences.version_id", versionId)
      const taken = (others ?? []).map((f) => {
        const at = f.occurrences[0]?.location as { start?: number; end?: number } | null
        return { ruleId: f.rule_id, start: at?.start ?? null, end: at?.end ?? null, quote: null }
      })
      created = await saveFlags(
        admin,
        submissionId,
        versionId,
        step.findings.filter(
          (f) => f.source === "ai" && !taken.some((t) => t.ruleId === f.ruleId && samePlace(t, f)),
        ),
      )
    }
  } catch (error) {
    ai = { ok: false, error: error instanceof Error ? error.message : String(error), attempts: ai.attempts }
  }

  await admin
    .from("check_runs")
    .update({ status: "done", ...aiColumns(ai), finished_at: new Date().toISOString() })
    .eq("id", run.id)
  await admin.rpc("refresh_risk_score", { p_submission_id: submissionId })
  await recordAudits([
    {
      action: "check.retried",
      actorId,
      ...base,
      metadata: { check_run_id: run.id, ai: ai.ok ? "done" : "failed", flags: created.length },
    },
    ...aiEvents(ai, base, run.id),
    ...flagEvents(created, base),
  ])
  return ai.ok ? "done" : "failed"
}

export type DraftCheck = { findings: CheckFinding[]; checkedAt: string; aiFinished: boolean }

/**
 * "Check for issues" on a draft: the same pipeline, results kept only on the draft's check
 * run (overwritten each time), never turned into flags or audited.
 */
export async function checkDraftCopy(submissionId: string, doc: unknown): Promise<DraftCheck> {
  return checkDraftText(submissionId, isRichTextDoc(doc) ? extractText(doc).text : "")
}

/** The same private preview for a web page, email, PDF or image: its words, already read. */
export async function checkDraftText(submissionId: string, text: string): Promise<DraftCheck> {
  const admin = createAdminClient()
  const { scope } = await loadScope(admin, submissionId)
  const { rules, terms } = await loadRules(admin, scope.product)
  const startedAt = new Date().toISOString()
  const { findings, ai } = await claudeStep(text, scope, terms, rules, runRules(text, rules, scope, terms))
  const checkedAt = new Date().toISOString()

  const result = { findings, checked_at: checkedAt, ai_status: ai.ok ? "done" : "failed" } as unknown as Json
  const row = {
    status: "done" as const,
    ...aiColumns(ai),
    prompt_version: PROMPT_VERSION,
    draft_result: result,
    rules_snapshot: snapshot(rules, scope, terms),
    started_at: startedAt,
    finished_at: checkedAt,
  }
  const { data: existing } = await admin
    .from("check_runs")
    .select("id")
    .eq("submission_id", submissionId)
    .eq("scope", "draft")
    .maybeSingle()
  const { error } = existing
    ? await admin.from("check_runs").update(row).eq("id", existing.id)
    : await admin.from("check_runs").insert({ submission_id: submissionId, scope: "draft", ...row })
  if (error) console.error("couldn't keep the draft check", submissionId, error.message)

  return { findings, checkedAt, aiFinished: ai.ok }
}

/** What a check ran with, so its result can be reproduced or compared later. */
function snapshot(rules: LoadedRule[], scope: Scope, terms: ProductTerms | null): Json {
  return { scope, rules: rulesFor(rules, scope), ai_rules: aiRulesFor(rules, scope), terms } as unknown as Json
}
