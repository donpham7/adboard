import { formatAge } from "@/lib/format"

/** Risk scores at or above this count as high risk (design: 7–10 is High risk). */
export const HIGH_RISK_MIN = 7

export const QUEUE_VIEWS = {
  self: "My queue",
  unassigned: "Unassigned",
  "high-risk": "High risk",
  affiliates: "From partners",
} as const

export type QueueView = keyof typeof QUEUE_VIEWS

export function parseQueueView(value: unknown): QueueView {
  return typeof value === "string" && value in QUEUE_VIEWS ? (value as QueueView) : "self"
}

/** Review goal: work waiting longer than this is overdue (matches start_next_review()). */
export const OVERDUE_AFTER_MS = 2 * 24 * 60 * 60 * 1000

export type QueueItem = {
  id: string
  risk: number | null
  waitingSince: string
}

/** Queue order: overdue first, then riskiest (unscored last), then oldest. */
export function compareQueueItems(a: QueueItem, b: QueueItem, now: Date = new Date()): number {
  const overdue = (item: QueueItem) =>
    now.getTime() - new Date(item.waitingSince).getTime() > OVERDUE_AFTER_MS
  const byOverdue = Number(overdue(b)) - Number(overdue(a))
  if (byOverdue !== 0) return byOverdue
  const byRisk = (b.risk ?? -1) - (a.risk ?? -1)
  if (byRisk !== 0) return byRisk
  return new Date(a.waitingSince).getTime() - new Date(b.waitingSince).getTime()
}

export function isOverdue(waitingSince: string, now: Date = new Date()) {
  return now.getTime() - new Date(waitingSince).getTime() > OVERDUE_AFTER_MS
}

// ---------------------------------------------------------------------------
// Risk levels, flag counts and the "Up next" pick (pure, so they're unit tested)
// ---------------------------------------------------------------------------

export type RiskLevel = "high" | "medium" | "low"

/** The band a 1–10 risk score falls in: 7–10 high, 4–6 medium, 1–3 low, null when unscored. */
export function riskLevel(score: number | null | undefined): RiskLevel | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null
  if (score >= HIGH_RISK_MIN) return "high"
  if (score >= 4) return "medium"
  return "low"
}

export const RISK_LEVEL_LABEL: Record<RiskLevel, string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
}

/** Flags that still matter for a submission, by severity, plus how many still need a reviewer's call. */
export type FlagCounts = { high: number; medium: number; low: number; toReview: number }

type FlagLike = { status: string; rule: { severity: RiskLevel } | null }

/** Counts flags that are still to review (`open`) or confirmed; the rest no longer count. */
export function countFlags(flags: FlagLike[] | null | undefined): FlagCounts {
  const counts: FlagCounts = { high: 0, medium: 0, low: 0, toReview: 0 }
  for (const flag of flags ?? []) {
    if (flag.status !== "open" && flag.status !== "confirmed") continue
    counts[flag.rule?.severity ?? "medium"] += 1
    if (flag.status === "open") counts.toReview += 1
  }
  return counts
}

export function flagTotal(counts: FlagCounts) {
  return counts.high + counts.medium + counts.low
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** "3 flags", "1 flag" or "None". */
export function flagCountText(counts: FlagCounts) {
  const total = flagTotal(counts)
  return total ? plural(total, "flag") : "None"
}

/** The split by severity, High first: "1 high, 2 medium". */
export function flagSplitText(counts: FlagCounts) {
  return (["high", "medium", "low"] as const)
    .filter((s) => counts[s] > 0)
    .map((s) => `${counts[s]} ${s}`)
    .join(", ")
}

export type QueueRow = QueueItem & { assigneeId: string | null; flags: FlagCounts }

/**
 * What "Start next review" would open (same order as start_next_review()): the first of your
 * own assigned work in queue order, else the first unassigned item. Null when there's neither.
 */
export function nextUpItem<T extends QueueItem & { assigneeId: string | null }>(
  rows: T[],
  userId: string,
  now: Date = new Date(),
): T | null {
  const sorted = [...rows].sort((a, b) => compareQueueItems(a, b, now))
  return (
    sorted.find((row) => row.assigneeId === userId) ??
    sorted.find((row) => row.assigneeId === null) ??
    null
  )
}

/**
 * Why an item is next, in plain words. `overdue` ("Overdue, waiting 3 days") is shown in red
 * with a clock; `reason` is the plain part ("High risk, 3 flags to review", or "Waiting 5 hours"
 * when nothing else stands out).
 */
export function whyNext(
  row: Pick<QueueRow, "risk" | "waitingSince" | "flags">,
  now: Date = new Date(),
): { overdue: string | null; reason: string | null } {
  const age = row.waitingSince ? formatAgeShort(row.waitingSince, now) : null
  const overdue = row.waitingSince && isOverdue(row.waitingSince, now) ? `Overdue, waiting ${age}` : null

  const parts: string[] = []
  const level = riskLevel(row.risk)
  if (level === "high" || level === "medium") parts.push(RISK_LEVEL_LABEL[level])
  if (row.flags.toReview > 0) parts.push(`${plural(row.flags.toReview, "flag")} to review`)
  else if (flagTotal(row.flags) > 0) parts.push("Ready for a decision")

  let reason = parts.length ? parts.join(", ") : null
  if (!reason && !overdue && age) reason = age === "just now" ? "Sent just now" : `Waiting ${age}`
  return { overdue, reason }
}

function formatAgeShort(waitingSince: string, now: Date) {
  const text = formatAge(waitingSince, now)
  return text === "Just now" ? "just now" : text
}
