import { toDocRange, type TextSegment } from "@/lib/rich-text/doc"
import { isClosed, type FlagStatus } from "@/lib/review/decision-state"
import type { Finding } from "@/lib/rules/engine"

/** What the flags panel shows for one flag or draft finding. */
export type FlagView = {
  id: string
  number: number
  ruleId: string
  title: string
  severity: "high" | "medium" | "low"
  regulation: string
  citation: string | null
  explanation: string
  suggestedFix: string | null
  source: "rule" | "ai" | "manual"
  /** The flagged words, and where they are in the text; null when it's about something missing. */
  quote: string | null
  start: number | null
  end: number | null
  status: FlagStatus
  dismissReason: string | null
  /** Who added it, for flags a reviewer added. */
  addedBy: string | null
  comments: FlagComment[]
}

export type FlagComment = {
  id: string
  author: string
  body: string
  createdAt: string
}

export type RuleInfo = {
  id: string
  title: string
  severity: "high" | "medium" | "low"
  regulation: string
  citation: string | null
}

/** Numbers flags in reading order (missing-wording flags last), matching the text's markers. */
export function numberFlags<T extends { start: number | null }>(flags: T[]): (T & { number: number })[] {
  return [...flags]
    .sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity))
    .map((f, i) => ({ ...f, number: i + 1 }))
}

/** Turns draft-check findings into panel flags using each rule's title and severity. */
export function findingsToFlags(
  findings: (Finding & { source?: "rule" | "ai" })[],
  rules: Map<string, RuleInfo>): FlagView[] {
  return numberFlags(
    findings.flatMap((f, i) => {
      const rule = rules.get(f.ruleId)
      if (!rule) return []
      return [
        {
          id: `draft-${i}`,
          ruleId: f.ruleId,
          title: rule.title,
          severity: rule.severity,
          regulation: rule.regulation,
          citation: rule.citation,
          explanation: f.explanation,
          suggestedFix: f.suggestedFix,
          source: f.source ?? "rule",
          quote: f.quote,
          start: f.start,
          end: f.end,
          status: "open" as const,
          dismissReason: null,
          addedBy: null,
          comments: [],
        },
      ]
    }),
  )
}

/** A flagged range in the editor (design: Highlight). */
export type Highlight = {
  id: string
  from: number
  to: number
  number: number
  severity: FlagView["severity"]
  /** Dismissed, fixed or no longer applies: drawn muted. */
  closed?: boolean
}

/** Where each flag's words sit in the editor, from the text positions saved with the content. */
export function flagsToHighlights(flags: FlagView[], segments: TextSegment[]): Highlight[] {
  return flags.flatMap((f) => {
    if (f.start === null || f.end === null) return []
    const range = toDocRange(segments, f.start, f.end)
    return range
      ? [{ id: f.id, number: f.number, severity: f.severity, closed: isClosed(f.status), ...range }]
      : []
  })
}
