import type { Database } from "@/lib/supabase/database.types"

type Enums = Database["public"]["Enums"]
export type RuleKind = Enums["rule_kind"]
export type Severity = Enums["rule_severity"]
export type WorkspaceKind = Enums["workspace_kind"]

/**
 * Kinds a compliance manager can create in the app. The others are fixed: they can be renamed,
 * reworded or switched off, not rebuilt. An AI rule has no words: its description is what the
 * AI reads to decide what to flag.
 */
export const EDITABLE_KINDS = ["banned_phrase", "required_phrase", "ai"] as const
export type EditableKind = (typeof EDITABLE_KINDS)[number]

/** The kinds that are a list of words to look for. */
export const WORD_KINDS = ["banned_phrase", "required_phrase"] as const satisfies readonly EditableKind[]

/** Plain names for every kind, as the Rules tab shows them. */
export const KIND_LABEL: Record<RuleKind, string> = {
  banned_phrase: "Words not allowed",
  required_phrase: "Words required",
  trigger_companion: "Needs wording nearby",
  product_terms: "Checked against our terms",
  ai: "AI check",
  manual: "Added by reviewers",
}

export const SEVERITY_LABEL: Record<Severity, string> = { high: "High", medium: "Medium", low: "Low" }

export const WORKSPACE_KIND_LABEL: Record<WorkspaceKind, string> = {
  internal: "ClearPath ads",
  affiliate: "Partner ads",
}

/**
 * What the Add / Edit rule form holds. Lists are one entry per line in the form.
 * Empty scope lists mean "everywhere".
 */
export type RuleDraft = {
  kind: EditableKind
  title: string
  regulation: string
  citation: string
  severity: Severity
  /** Word rules: the explanation on a flag. AI rules: what the AI looks for (it explains each flag itself). */
  description: string
  suggestedFix: string
  /** The words to look for (word rules only; empty for AI rules). */
  phrases: string[]
  products: Enums["product"][]
  channels: Enums["channel"][]
  workspaceKinds: WorkspaceKind[]
  /** "Something else" flags this rule is made from (suggested rules). */
  sourceFlagIds: string[]
}

export function emptyDraft(): RuleDraft {
  return {
    kind: "banned_phrase",
    title: "",
    regulation: "",
    citation: "",
    severity: "medium",
    description: "",
    suggestedFix: "",
    phrases: [],
    products: [],
    channels: [],
    workspaceKinds: [],
    sourceFlagIds: [],
  }
}

// ---------------------------------------------------------------------------
// Limits and helpers
// ---------------------------------------------------------------------------

export const RULE_TITLE_MAX = 120
export const RULE_TEXT_MAX = 1000
export const PHRASE_MAX = 100
export const PHRASES_MAX = 50

/** Patterns the starter "needs wording nearby" rules use instead of exact words (see the rule engine). */
export const TRIGGER_PATTERNS = {
  "{rate}": "a rate (like 5.99%)",
  "{payment}": "a payment amount (like $199/mo)",
  "{term}": "a loan length (like 36 months)",
  "{down_payment}": "a down payment",
} as const
export type TriggerPattern = keyof typeof TRIGGER_PATTERNS
export const isTriggerPattern = (value: string): value is TriggerPattern => value in TRIGGER_PATTERNS

const PRODUCTS: Enums["product"][] = ["personal_loan", "credit_card", "mortgage_prequal"]
const CHANNELS: Enums["channel"][] = [
  "web",
  "social",
  "email",
  "sms",
  "display_ad",
  "search_ad",
  "video",
  "print",
  "other",
]
const WORKSPACE_KINDS: WorkspaceKind[] = ["internal", "affiliate"]
const SEVERITIES: Severity[] = ["high", "medium", "low"]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isEditableKind = (kind: string): kind is EditableKind =>
  (EDITABLE_KINDS as readonly string[]).includes(kind)

/** True for rules made of a word list ("Words not allowed", "Words required"). */
export const usesWords = (kind: string): kind is (typeof WORD_KINDS)[number] =>
  (WORD_KINDS as readonly string[]).includes(kind)

/**
 * A readable id from the title, e.g. "Promises no credit check" → PROMISES_NO_CREDIT_CHECK,
 * with _2, _3… when it's taken. Ids never change, so a renamed rule keeps its first id.
 */
export function ruleIdFromTitle(title: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  let base = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
  if (!/^[A-Z]/.test(base)) base = `RULE_${base}`.replace(/_+$/, "")
  base = base.slice(0, 56).replace(/_+$/, "")
  if (base.length < 3) base = `${base}_RULE`
  let id = base
  for (let n = 2; used.has(id); n++) id = `${base}_${n}`
  return id
}

/** Trimmed, non-empty, without repeats (ignoring case and spacing). */
export function cleanList(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of values) {
    const value = raw.replace(/\s+/g, " ").trim()
    const key = value.toLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

/** Splits a "one per line" box into a list. */
export const linesToList = (text: string) => cleanList(text.split(/\r?\n/))

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type RuleErrors = Partial<Record<keyof RuleDraft, string>>
export type ParsedRule = { ok: true; draft: RuleDraft } | { ok: false; errors: RuleErrors }

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")
const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])
const pick = <T extends string>(v: unknown, allowed: readonly T[]) =>
  [...new Set(strList(v))].filter((x): x is T => (allowed as readonly string[]).includes(x))

/**
 * Checks what the Add / Edit rule form sent. `fixedKind`: editing a rule whose kind can't be
 * edited here (product terms, reviewer rules), so its kind and words aren't checked. AI rules
 * have no words, so any sent are dropped.
 */
export function parseRuleDraft(input: unknown, { fixedKind = false } = {}): ParsedRule {
  const v = (input ?? {}) as Record<string, unknown>
  const errors: RuleErrors = {}

  const kind = str(v.kind)
  if (!fixedKind && !isEditableKind(kind)) errors.kind = "Choose what the rule checks."

  const title = str(v.title).replace(/\s+/g, " ")
  if (!title) errors.title = "Give the rule a name."
  else if (title.length > RULE_TITLE_MAX) errors.title = `Keep the name under ${RULE_TITLE_MAX} characters.`

  const regulation = str(v.regulation)
  if (!regulation) errors.regulation = "Say which regulation it's about, e.g. Reg Z or UDAAP."
  else if (regulation.length > 60) errors.regulation = "Keep this short, e.g. Reg Z."

  const citation = str(v.citation)
  if (citation.length > 120) errors.citation = "Keep the citation under 120 characters."

  const severity = str(v.severity) as Severity
  if (!SEVERITIES.includes(severity)) errors.severity = "Choose how serious it is."

  const description = str(v.description)
  if (!description)
    errors.description =
      kind === "ai"
        ? "Say what the AI should look for."
        : "Explain the problem; reviewers and writers see this on the flag."
  else if (description.length > RULE_TEXT_MAX) errors.description = `Keep this under ${RULE_TEXT_MAX} characters.`

  const suggestedFix = str(v.suggestedFix)
  if (suggestedFix.length > RULE_TEXT_MAX) errors.suggestedFix = `Keep this under ${RULE_TEXT_MAX} characters.`

  const phrases = cleanList(strList(v.phrases))

  const words = !fixedKind && usesWords(kind)
  if (words) {
    if (phrases.length === 0) errors.phrases = "Add at least one word or phrase."
    else if (phrases.length > PHRASES_MAX) errors.phrases = `Use at most ${PHRASES_MAX}.`
    else if (phrases.some((p) => p.length > PHRASE_MAX)) errors.phrases = `Keep each one under ${PHRASE_MAX} characters.`
    else if (phrases.some(isTriggerPattern)) errors.phrases = "Write out the words."
  }

  const sourceFlagIds = [...new Set(strList(v.sourceFlagIds))].filter((id) => UUID.test(id))

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    draft: {
      kind: isEditableKind(kind) ? kind : "banned_phrase",
      title,
      regulation,
      citation,
      severity,
      description,
      suggestedFix,
      phrases: words ? phrases : [],
      products: pick(v.products, PRODUCTS),
      channels: pick(v.channels, CHANNELS),
      workspaceKinds: pick(v.workspaceKinds, WORKSPACE_KINDS),
      sourceFlagIds,
    },
  }
}

/** The `rules.params` for a draft, in the shape the database checks. */
export function draftParams(draft: RuleDraft): { phrases: string[] } | Record<string, never> {
  return usesWords(draft.kind) ? { phrases: draft.phrases } : {}
}

// ---------------------------------------------------------------------------
// Reading rules back
// ---------------------------------------------------------------------------

/** The rule columns the Rules tab and the form use. */
export type RuleRow = {
  id: string
  title: string
  regulation: string
  citation: string | null
  description: string
  suggested_fix: string | null
  severity: Severity
  kind: RuleKind
  params: unknown
  products: Enums["product"][]
  channels: Enums["channel"][]
  content_types: Enums["content_type"][]
  workspace_kinds: WorkspaceKind[]
  active: boolean
}

const paramList = (params: unknown, key: string) => {
  const value = (params as Record<string, unknown> | null)?.[key]
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : []
}

/** A rule as the form edits it. */
export function ruleToDraft(rule: RuleRow): RuleDraft {
  return {
    kind: isEditableKind(rule.kind) ? rule.kind : "banned_phrase",
    title: rule.title,
    regulation: rule.regulation,
    citation: rule.citation ?? "",
    severity: rule.severity,
    description: rule.description,
    suggestedFix: rule.suggested_fix ?? "",
    phrases: paramList(rule.params, "phrases"),
    products: rule.products,
    channels: rule.channels,
    workspaceKinds: rule.workspace_kinds,
    sourceFlagIds: [],
  }
}

const quoteList = (list: string[], max = 3) => {
  const shown = list.slice(0, max).map((p) => (isTriggerPattern(p) ? TRIGGER_PATTERNS[p] : `“${p}”`))
  const more = list.length - shown.length
  return more > 0 ? `${shown.join(", ")} and ${more} more` : shown.join(", ")
}

/** One plain line about what a rule checks, for the rules list. */
export function ruleSummary(rule: Pick<RuleRow, "kind" | "params" | "description">): string {
  switch (rule.kind) {
    case "banned_phrase":
      return `Flags ${quoteList(paramList(rule.params, "phrases"))}`
    case "required_phrase": {
      const phrases = paramList(rule.params, "phrases")
      return phrases.length === 1 ? `Must say ${quoteList(phrases)}` : `Must say one of ${quoteList(phrases)}`
    }
    case "trigger_companion": {
      const window = Number((rule.params as Record<string, unknown> | null)?.window) || 20
      return `When it mentions ${quoteList(paramList(rule.params, "triggers"), 2)}, it must say ${quoteList(
        paramList(rule.params, "companions"),
        2,
      )} within ${window} words`
    }
    case "product_terms": {
      const measure = (rule.params as Record<string, unknown> | null)?.measure
      return measure === "amount"
        ? "Loan amounts must be within our product terms"
        : "Rates must be within our product terms"
    }
    default:
      return rule.description
  }
}

/** Where a rule applies, in words: "Everywhere" or e.g. "Credit card · Email · Partner ads". */
export function scopeSummary(
  rule: Pick<RuleRow, "products" | "channels" | "workspace_kinds">,
  labels: { product: Record<string, string>; channel: Record<string, string> },
): string {
  const parts = [
    rule.products.map((p) => labels.product[p]).join(", "),
    rule.channels.map((c) => labels.channel[c]).join(", "),
    rule.workspace_kinds.map((k) => WORKSPACE_KIND_LABEL[k]).join(", "),
  ].filter(Boolean)
  return parts.length ? parts.join(" · ") : "Everywhere"
}
