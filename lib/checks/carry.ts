import { locateQuote } from "@/lib/ai/review"
import type { Finding } from "@/lib/rules/engine"

// Carry-forward on a new version (ARCHITECTURE.md §6): flags from the previous version that
// are still there move onto the new version with their thread; the rest are outdated.

export type PreviousFlag = {
  id: string
  ruleId: string
  source: "rule" | "ai" | "manual"
  status: "open" | "confirmed" | "dismissed" | "resolved"
  quote: string | null
  explanation: string
}

export type Place = { start: number | null; end: number | null; quote: string | null }

const norm = (s: string | null) =>
  s === null
    ? null
    : s
        .toLowerCase()
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201c\u201d]/g, '"')
        .replace(/\s+/g, " ")
        .trim()

/**
 * Rule flags: same rule and the same words (ignoring case and spacing) → carried. A flag for
 * missing wording (no quote) carries while that wording is still missing. Each finding carries
 * at most one flag; findings left over become new flags.
 */
export function matchRuleFlags(previous: PreviousFlag[], findings: Finding[]) {
  const remaining = [...findings]
  const carried: { flag: PreviousFlag; finding: Finding }[] = []
  const gone: PreviousFlag[] = []
  for (const flag of previous) {
    const i = remaining.findIndex((f) => f.ruleId === flag.ruleId && norm(f.quote) === norm(flag.quote))
    if (i < 0) {
      gone.push(flag)
    } else {
      carried.push({ flag, finding: remaining[i] })
      remaining.splice(i, 1)
    }
  }
  return { carried, remaining, gone }
}

/**
 * AI and reviewer flags when Claude couldn't say which are still present: carried if their
 * words are still in the ad (or they were about the ad as a whole), outdated if the words are gone.
 */
export function matchByQuote(previous: PreviousFlag[], text: string): (Place | "gone")[] {
  return previous.map((flag) => {
    if (flag.quote === null) return { start: null, end: null, quote: null }
    const at = locateQuote(text, flag.quote)
    return at ? { ...at, quote: text.slice(at.start, at.end) } : "gone"
  })
}

/** Which flags to outdate: only ones still waiting on someone. Dismissed and resolved stay as decided. */
export const toOutdate = (gone: PreviousFlag[]) => gone.filter((f) => f.status === "open" || f.status === "confirmed")

/** True when two places overlap, or both are about the ad as a whole. */
export function samePlace(a: Place, b: Place): boolean {
  if (a.start === null || b.start === null) return a.start === null && b.start === null
  return a.start < (b.end ?? a.start) && b.start < (a.end ?? b.start)
}
