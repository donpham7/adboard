import { PRODUCT_LABEL, type Product } from "@/lib/submissions/labels"
import type { Database } from "@/lib/supabase/database.types"

import { findPhrase, normalize, normalizePhrase, toOriginal, wordIndexes, type Normalized } from "./normalize"
import { MONEY_VALUE, RATE_VALUE, triggerRegex } from "./patterns"

type Enums = Database["public"]["Enums"]

/** The parts of a `rules` row the engine needs. */
export type Rule = {
  id: string
  title: string
  description: string
  suggested_fix: string | null
  severity: Enums["rule_severity"]
  kind: Enums["rule_kind"]
  params: unknown
  products: Enums["product"][]
  channels: Enums["channel"][]
  content_types: Enums["content_type"][]
  workspace_kinds: Enums["workspace_kind"][]
  active: boolean
}

/** ClearPath's terms for one product (`product_terms.terms`). Every part is optional. */
export type ProductTerms = {
  apr_ranges?: { min: number; max: number; label?: string }[]
  amount?: { min: number; max: number }
}

export type Scope = {
  product: Enums["product"]
  channel: Enums["channel"]
  contentType: Enums["content_type"]
  workspaceKind: Enums["workspace_kind"]
}

/** One problem found. `start`/`end` are offsets in the ad's text; null when it's about what's missing. */
export type Finding = {
  ruleId: string
  start: number | null
  end: number | null
  quote: string | null
  explanation: string
  suggestedFix: string | null
}

const applies = <T>(list: T[], value: T) => list.length === 0 || list.includes(value)

/** The active rules that apply to this submission and that code can check (not AI rules). */
export function rulesFor(rules: Rule[], scope: Scope): Rule[] {
  return rules.filter(
    (r) =>
      r.active &&
      r.kind !== "ai" &&
      r.kind !== "manual" &&
      applies(r.products, scope.product) &&
      applies(r.channels, scope.channel) &&
      applies(r.content_types, scope.contentType) &&
      applies(r.workspace_kinds, scope.workspaceKind),
  )
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : []

function param(rule: Rule, key: string): unknown {
  return rule.params && typeof rule.params === "object" ? (rule.params as Record<string, unknown>)[key] : undefined
}

/**
 * Runs the rules over the ad's text. Pure: same text, rules and terms always give the same
 * findings, in the order they appear in the text (missing-phrase findings last).
 */
export function runRules(
  input: string,
  rules: Rule[],
  scope: Scope,
  terms: ProductTerms | null,
): Finding[] {
  const n = normalize(input)
  const words = wordIndexes(n.text)
  const findings: Finding[] = []

  for (const rule of rulesFor(rules, scope)) {
    const at = (start: number, end: number, explanation = rule.description): Finding => {
      const o = toOriginal(n, start, end)
      return {
        ruleId: rule.id,
        start: o.start,
        end: o.end,
        quote: input.slice(o.start, o.end),
        explanation,
        suggestedFix: rule.suggested_fix,
      }
    }

    switch (rule.kind) {
      case "banned_phrase": {
        const spans = strings(param(rule, "phrases")).flatMap((p) => findPhrase(n.text, normalizePhrase(p)))
        for (const s of merge(spans)) findings.push(at(s.start, s.end))
        break
      }
      case "required_phrase": {
        const present = strings(param(rule, "phrases")).some(
          (p) => findPhrase(n.text, normalizePhrase(p)).length > 0,
        )
        if (!present && n.text !== "") {
          findings.push({
            ruleId: rule.id,
            start: null,
            end: null,
            quote: null,
            explanation: rule.description,
            suggestedFix: rule.suggested_fix,
          })
        }
        break
      }
      case "trigger_companion": {
        const window = Number(param(rule, "window")) || 20
        const companions = strings(param(rule, "companions")).flatMap((c) =>
          findPhrase(n.text, normalizePhrase(c)),
        )
        const triggers = merge(
          strings(param(rule, "triggers")).flatMap((t) => matchAll(n.text, triggerRegex(t, normalizePhrase(t)))),
        )
        for (const t of triggers) {
          const near = companions.some((c) => wordDistance(words, t, c) <= window)
          if (!near) findings.push(at(t.start, t.end))
        }
        break
      }
      case "product_terms": {
        if (!terms) break
        const measure = param(rule, "measure")
        if (measure === "apr") findings.push(...rateFindings(n, words, terms, scope.product, at))
        if (measure === "amount") findings.push(...amountFindings(n, words, terms, scope.product, at))
        break
      }
      case "ai":
        break
    }
  }

  return findings.sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity))
}

type Span = { start: number; end: number }

function matchAll(text: string, re: RegExp): Span[] {
  const spans: Span[] = []
  for (const m of text.matchAll(re)) {
    if (m[0].length === 0) continue
    // Don't count the trailing space a pattern may take.
    const value = m[0].trimEnd()
    spans.push({ start: m.index, end: m.index + value.length })
  }
  return spans
}

/** Joins overlapping spans so one piece of text gives one finding per rule. */
function merge(spans: Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end)
  const out: Span[] = []
  for (const s of sorted) {
    const last = out[out.length - 1]
    if (last && s.start < last.end) last.end = Math.max(last.end, s.end)
    else out.push({ ...s })
  }
  return out
}

/** Words between two spans; 0 when they touch or overlap. */
function wordDistance(words: number[], a: Span, b: Span): number {
  if (a.start < b.end && b.start < a.end) return 0
  const [first, second] = a.start < b.start ? [a, b] : [b, a]
  return words[second.start] - words[first.end - 1]
}

const RATE_CONTEXT = /\b(apr|rates?|interest|annual percentage)\b/
const AMOUNT_CONTEXT = /\b(loans?|borrow|borrowing|up to|amounts?|get|from|financing|credit line)\b/
const NOT_A_RATE = /^ ?(down|off|cash ?back|approval|approved|of )/

/** The words around a span, for deciding whether a number is a rate or an amount. */
function around(n: Normalized, words: number[], span: Span, count: number): string {
  const lo = words[span.start] - count
  const hi = words[span.end - 1] + count
  let s = span.start
  while (s > 0 && words[s - 1] >= lo) s--
  let e = span.end
  while (e < n.text.length && words[e] <= hi) e++
  return n.text.slice(s, e)
}

const percent = (v: number) => `${Number.isInteger(v) ? v : v.toFixed(2)}%`
const dollars = (v: number) => `$${v.toLocaleString("en-US")}`

function rateFindings(
  n: Normalized,
  words: number[],
  terms: ProductTerms,
  product: Product,
  at: (start: number, end: number, explanation?: string) => Finding,
): Finding[] {
  const ranges = terms.apr_ranges ?? []
  if (ranges.length === 0) return []
  const offered = ranges
    .map((r) => (r.min === r.max ? percent(r.min) : `${percent(r.min)}–${percent(r.max)}`) + (r.label ? ` ${r.label}` : ""))
    .join(" or ")
  const out: Finding[] = []
  for (const m of n.text.matchAll(RATE_VALUE)) {
    const span = { start: m.index, end: m.index + m[0].length }
    if (NOT_A_RATE.test(n.text.slice(span.end))) continue
    if (!RATE_CONTEXT.test(around(n, words, span, 4))) continue
    const value = Number(m[1])
    if (ranges.some((r) => value >= r.min && value <= r.max)) continue
    out.push(
      at(
        span.start,
        span.end,
        `${percent(value)} isn’t a rate ClearPath offers. ${PRODUCT_LABEL[product]} APRs are ${offered}.`,
      ),
    )
  }
  return out
}

function amountFindings(
  n: Normalized,
  words: number[],
  terms: ProductTerms,
  product: Product,
  at: (start: number, end: number, explanation?: string) => Finding,
): Finding[] {
  const range = terms.amount
  if (!range) return []
  const out: Finding[] = []
  for (const m of n.text.matchAll(MONEY_VALUE)) {
    const span = { start: m.index, end: m.index + m[0].length }
    // A payment ("$199/mo") or fee isn't a loan amount.
    if (/^ ?(\/|per |a |each )/.test(n.text.slice(span.end))) continue
    if (!AMOUNT_CONTEXT.test(around(n, words, span, 3))) continue
    const value = Number(m[1].replace(/,/g, ""))
    if (value >= range.min && value <= range.max) continue
    out.push(
      at(
        span.start,
        span.end,
        `${dollars(value)} is outside what ClearPath offers. ${PRODUCT_LABEL[product]} amounts run from ${dollars(range.min)} to ${dollars(range.max)}.`,
      ),
    )
  }
  return out
}
