import type { Json } from "@/lib/supabase/database.types"
import type { Product } from "@/lib/submissions/labels"

/**
 * The Product terms form: turns a product's `product_terms.terms` JSON into
 * plain text fields and back. Keys the form doesn't know about are kept as
 * they are, and so are any extra APR ranges beyond the one the form shows
 * (plus the credit card's intro range).
 */

export type TermsJson = { [key: string]: Json | undefined }

export type TermsField =
  | "aprMin"
  | "aprMax"
  | "introApr"
  | "introMonths"
  | "amountMin"
  | "amountMax"
  | "termMin"
  | "termMax"
  | "feeMin"
  | "feeMax"
  | "annualFee"
  | "nmlsId"

/** What the person typed, field by field. */
export type TermsFormValues = Partial<Record<TermsField, string>>
export type TermsFormErrors = Partial<Record<TermsField, string>>

export type TermsFieldDef = { key: TermsField; label: string; hint?: string }

/** Fields per product, in rows (pairs sit side by side). */
export const TERMS_FIELDS: Record<Product, TermsFieldDef[][]> = {
  personal_loan: [
    [
      { key: "aprMin", label: "Lowest APR (%)" },
      { key: "aprMax", label: "Highest APR (%)" },
    ],
    [
      { key: "amountMin", label: "Smallest loan ($)" },
      { key: "amountMax", label: "Largest loan ($)" },
    ],
    [
      { key: "termMin", label: "Shortest repayment term (months)" },
      { key: "termMax", label: "Longest repayment term (months)" },
    ],
    [
      { key: "feeMin", label: "Lowest origination fee (%)" },
      { key: "feeMax", label: "Highest origination fee (%)" },
    ],
  ],
  credit_card: [
    [
      { key: "introApr", label: "Intro APR (%)" },
      { key: "introMonths", label: "Intro APR months" },
    ],
    [
      { key: "aprMin", label: "Lowest APR after the intro (%)" },
      { key: "aprMax", label: "Highest APR after the intro (%)" },
    ],
    [{ key: "annualFee", label: "Annual fee ($)" }],
  ],
  mortgage_prequal: [
    [
      { key: "aprMin", label: "Lowest APR (%)" },
      { key: "aprMax", label: "Highest APR (%)" },
    ],
    [
      { key: "amountMin", label: "Smallest loan ($)" },
      { key: "amountMax", label: "Largest loan ($)" },
    ],
    [{ key: "nmlsId", label: "NMLS ID", hint: "ClearPath’s licensing number, shown on mortgage ads." }],
  ],
}

export function fieldsFor(product: Product): TermsField[] {
  return TERMS_FIELDS[product].flat().map((f) => f.key)
}

// ---------------------------------------------------------------------------
// JSON -> form
// ---------------------------------------------------------------------------

type Range = { min: number; max: number }
type AprRange = { min: number; max: number; label?: string; [key: string]: Json | undefined }

function asObject(value: unknown): TermsJson {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as TermsJson) : {}
}

function asRange(value: unknown): Partial<Range> {
  const o = asObject(value)
  return {
    min: typeof o.min === "number" ? o.min : undefined,
    max: typeof o.max === "number" ? o.max : undefined,
  }
}

function aprRanges(terms: TermsJson): AprRange[] {
  const ranges = Array.isArray(terms.apr_ranges) ? terms.apr_ranges : []
  return ranges.filter(
    (r): r is AprRange =>
      !!r && typeof r === "object" && !Array.isArray(r) && typeof r.min === "number" && typeof r.max === "number"
  )
}

const isIntro = (r: AprRange) => r.label === "intro"

const num = (v: number | undefined) => (v === undefined ? "" : String(v))
const money = (v: number | undefined) => (v === undefined ? "" : v.toLocaleString("en-US"))

/** The form's starting values for a product's saved terms. */
export function termsToForm(product: Product, raw: unknown): TermsFormValues {
  const terms = asObject(raw)
  const ranges = aprRanges(terms)
  const ongoing = ranges.find((r) => !isIntro(r))
  const values: TermsFormValues = {
    aprMin: num(ongoing?.min),
    aprMax: num(ongoing?.max),
  }
  if (product === "credit_card") {
    const intro = ranges.find(isIntro)
    values.introApr = num(intro?.max)
    values.introMonths = num(typeof terms.intro_months === "number" ? terms.intro_months : undefined)
    values.annualFee = num(typeof terms.annual_fee === "number" ? terms.annual_fee : undefined)
    return values
  }
  const amount = asRange(terms.amount)
  values.amountMin = money(amount.min)
  values.amountMax = money(amount.max)
  if (product === "personal_loan") {
    const term = asRange(terms.term_months)
    const fee = asRange(terms.origination_fee_pct)
    values.termMin = num(term.min)
    values.termMax = num(term.max)
    values.feeMin = num(fee.min)
    values.feeMax = num(fee.max)
  } else {
    values.nmlsId = typeof terms.nmls_id === "string" ? terms.nmls_id : ""
  }
  return values
}

// ---------------------------------------------------------------------------
// Form -> JSON
// ---------------------------------------------------------------------------

type NumberRule = {
  max: number
  /** Over-the-limit message. */
  tooBig: string
  whole?: boolean
  /** Must be above zero (a loan of $0 isn't a loan). */
  positive?: boolean
}

const APR: NumberRule = { max: 100, tooBig: "APRs can’t be over 100%." }
const AMOUNT: NumberRule = {
  max: 100_000_000,
  tooBig: "That’s more than any loan ClearPath makes.",
  whole: true,
  positive: true,
}
const MONTHS: NumberRule = { max: 480, tooBig: "Use 480 months (40 years) or fewer.", whole: true, positive: true }
const FEE_PCT: NumberRule = { max: 100, tooBig: "A fee can’t be over 100%." }
const INTRO_MONTHS: NumberRule = { max: 60, tooBig: "Use 60 months or fewer.", whole: true, positive: true }
const ANNUAL_FEE: NumberRule = { max: 10_000, tooBig: "Use $10,000 or less." }

export type ParseResult = { ok: true; terms: TermsJson } | { ok: false; errors: TermsFormErrors }

/**
 * Checks what was typed and builds the new terms JSON. `existing` is the
 * saved terms: keys and APR ranges the form doesn't show are carried over.
 */
export function parseTermsForm(product: Product, input: unknown, existing: unknown = {}): ParseResult {
  const typed = asObject(input)
  const errors: TermsFormErrors = {}
  const text = (key: TermsField) => {
    const v = typed[key]
    return typeof v === "string" ? v.trim() : ""
  }

  function number(key: TermsField, rule: NumberRule): number | undefined {
    const cleaned = text(key).replace(/[$%,\s]/g, "")
    if (cleaned === "") {
      errors[key] = "Enter a number."
      return undefined
    }
    if (!/^-?\d*\.?\d+$/.test(cleaned)) {
      errors[key] = "Enter a number, like 7.99."
      return undefined
    }
    const value = Number(cleaned)
    if (value < 0) errors[key] = "Can’t be below 0."
    else if (rule.positive && value === 0) errors[key] = "Must be more than 0."
    else if (rule.whole && !Number.isInteger(value)) errors[key] = "Use a whole number."
    else if (!rule.whole && /\.\d{3,}$/.test(cleaned)) errors[key] = "Use at most two decimal places."
    else if (value > rule.max) errors[key] = rule.tooBig
    else return value
    return undefined
  }

  function range(minKey: TermsField, maxKey: TermsField, rule: NumberRule, smaller: string): Range | undefined {
    const min = number(minKey, rule)
    const max = number(maxKey, rule)
    if (min === undefined || max === undefined) return undefined
    if (min > max) {
      errors[maxKey] = `Can’t be lower than the ${smaller}.`
      return undefined
    }
    return { min, max }
  }

  const base = asObject(existing)
  const terms: TermsJson = { ...base }
  const ranges = aprRanges(base)

  const ongoing = range("aprMin", "aprMax", APR, "lowest APR")
  let intro: number | undefined

  if (product === "credit_card") {
    intro = number("introApr", APR)
    const months = number("introMonths", INTRO_MONTHS)
    const fee = number("annualFee", ANNUAL_FEE)
    if (months !== undefined) terms.intro_months = months
    if (fee !== undefined) terms.annual_fee = fee
  } else {
    const amount = range("amountMin", "amountMax", AMOUNT, "smallest loan")
    if (amount) terms.amount = { ...asObject(base.amount), ...amount }
    if (product === "personal_loan") {
      const term = range("termMin", "termMax", MONTHS, "shortest term")
      const fee = range("feeMin", "feeMax", FEE_PCT, "lowest fee")
      if (term) terms.term_months = { ...asObject(base.term_months), ...term }
      if (fee) terms.origination_fee_pct = { ...asObject(base.origination_fee_pct), ...fee }
    } else {
      const nmls = text("nmlsId").replace(/\s/g, "")
      if (nmls === "") errors.nmlsId = "Enter the NMLS ID."
      else if (!/^\d+$/.test(nmls)) errors.nmlsId = "Use digits only."
      else if (nmls.length > 12) errors.nmlsId = "That’s too long for an NMLS ID."
      else terms.nmls_id = nmls
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  terms.apr_ranges = mergeAprRanges(ranges, ongoing!, product === "credit_card" ? intro! : undefined)
  return { ok: true, terms }
}

/**
 * Replaces the first ongoing range (and the card's intro range) in place,
 * keeping any extra ranges and extra keys on each range.
 */
function mergeAprRanges(ranges: AprRange[], ongoing: Range, intro: number | undefined): Json[] {
  const out: AprRange[] = ranges.map((r) => ({ ...r }))
  const ongoingAt = out.findIndex((r) => !isIntro(r))
  if (ongoingAt === -1) out.push({ ...ongoing })
  else out[ongoingAt] = { ...out[ongoingAt], ...ongoing }

  if (intro !== undefined) {
    const introAt = out.findIndex(isIntro)
    const next = { min: intro, max: intro, label: "intro" }
    if (introAt === -1) out.unshift(next)
    else out[introAt] = { ...out[introAt], ...next }
  }
  return out
}

/**
 * The top-level keys whose values differ, with their before and after
 * values (for the audit log).
 */
export function changedTerms(
  before: unknown,
  after: unknown
): { before: TermsJson; after: TermsJson } | null {
  const a = asObject(before)
  const b = asObject(after)
  const changed = { before: {} as TermsJson, after: {} as TermsJson }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (stable(a[key] ?? null) === stable(b[key] ?? null)) continue
    changed.before[key] = a[key] ?? null
    changed.after[key] = b[key] ?? null
  }
  return Object.keys(changed.after).length > 0 ? changed : null
}

/** JSON with object keys sorted, so key order doesn't count as a change. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(",")}}`
  }
  return JSON.stringify(value)
}
