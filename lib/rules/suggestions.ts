import { normalizePhrase } from "./normalize"

/**
 * Suggested rules: reviewers' "Something else" flags (rule REVIEWER_OTHER), grouped by the
 * words they flagged, so a compliance manager can turn a repeated problem into a real rule.
 */

/** The rule reviewers pick when no rule covers the problem. */
export const SOMETHING_ELSE_RULE_ID = "REVIEWER_OTHER"

/** How far back suggestions look. */
export const SUGGESTION_WINDOW_DAYS = 90

/** One "Something else" flag, as the Rules tab needs it. */
export type SuggestionFlag = {
  id: string
  /** The flagged words (earliest occurrence), as the reviewer selected them. */
  quote: string
  /** The reviewer's explanation. */
  note: string
  reviewerId: string | null
  reviewerName: string | null
  submissionId: string
  submissionTitle: string
  createdAt: string
}

export type SuggestionNote = {
  flagId: string
  text: string
  by: string | null
  createdAt: string
}

export type RuleSuggestion = {
  /** The normalized words the group shares. */
  key: string
  /** The words as reviewers wrote them (newest flag's), without surrounding spaces or punctuation. */
  quote: string
  /** How many flags. */
  times: number
  /** How many different reviewers. */
  reviewers: number
  /** Newest first. */
  notes: SuggestionNote[]
  /** Each submission once, most recently flagged first. */
  submissions: { id: string; title: string }[]
  /** When it was last flagged. */
  lastSeen: string
  /** Every flag in the group: the rule made from it records these. */
  flagIds: string[]
}

// Anything that isn't a letter, a digit, or a sign that carries meaning in an ad ($199, 0%).
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}$£€%]+|[^\p{L}\p{N}$£€%]+$/gu

/** The flagged words without surrounding spaces or punctuation: “Just $199/mo.” → Just $199/mo */
export function trimQuote(quote: string): string {
  return quote.trim().replace(EDGE_PUNCTUATION, "")
}

/**
 * The words reduced to what makes two flags "the same problem": lower case, whitespace
 * collapsed, dashes read as spaces (as the rule check reads ads), and surrounding
 * punctuation dropped. "Just  $199/mo." and "just $199/mo" share a key.
 */
export function quoteKey(quote: string): string {
  return trimQuote(normalizePhrase(quote))
}

const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) =>
  b.createdAt.localeCompare(a.createdAt)

/**
 * Groups flags by their words. Flags already used by a rule (`usedFlagIds`) and flags with
 * no words are left out. Most often found first, then most recently seen.
 */
export function groupSuggestions(
  flags: SuggestionFlag[],
  usedFlagIds: Iterable<string> = [],
): RuleSuggestion[] {
  const used = new Set(usedFlagIds)
  const groups = new Map<string, SuggestionFlag[]>()

  for (const flag of flags) {
    if (used.has(flag.id)) continue
    const key = quoteKey(flag.quote)
    if (!key) continue
    const group = groups.get(key)
    if (group) group.push(flag)
    else groups.set(key, [flag])
  }

  const suggestions: RuleSuggestion[] = []
  for (const [key, group] of groups) {
    const sorted = [...group].sort(newestFirst)
    const reviewers = new Set(sorted.map((f) => f.reviewerId ?? f.reviewerName ?? f.id))
    const submissions = new Map<string, string>()
    for (const f of sorted) if (!submissions.has(f.submissionId)) submissions.set(f.submissionId, f.submissionTitle)

    suggestions.push({
      key,
      quote: trimQuote(sorted[0].quote),
      times: sorted.length,
      reviewers: reviewers.size,
      notes: sorted.map((f) => ({ flagId: f.id, text: f.note, by: f.reviewerName, createdAt: f.createdAt })),
      submissions: [...submissions].map(([id, title]) => ({ id, title })),
      lastSeen: sorted[0].createdAt,
      flagIds: sorted.map((f) => f.id),
    })
  }

  return suggestions.sort((a, b) => b.times - a.times || b.lastSeen.localeCompare(a.lastSeen))
}

/** "Found 3 times by 2 reviewers". */
export function foundLabel(s: Pick<RuleSuggestion, "times" | "reviewers">): string {
  const times = s.times === 1 ? "once" : s.times === 2 ? "twice" : `${s.times} times`
  return `Found ${times} by ${s.reviewers} ${s.reviewers === 1 ? "reviewer" : "reviewers"}`
}
