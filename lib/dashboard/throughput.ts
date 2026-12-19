// The manager's throughput numbers (WORKFLOWS.md W11): reading what public.throughput()
// returns, and saying it in everyday words.

export type Period = {
  reviewed: number
  medianSeconds: number | null
  firstTotal: number
  firstApproved: number
}

export type ReviewerRow = { id: string; name: string; decisions: number; medianSeconds: number | null }

export type Throughput = {
  days: number
  current: Period
  previous: Period
  waiting: { count: number; oldestSeconds: number | null }
  reviewers: ReviewerRow[]
}

type Obj = Record<string, unknown>

function obj(value: unknown): Obj {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : {}
}

function int(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0
}

function seconds(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? Math.max(0, n) : null
}

function readPeriod(value: unknown): Period {
  const w = obj(value)
  return {
    reviewed: int(w.reviewed),
    medianSeconds: seconds(w.median_seconds),
    firstTotal: int(w.first_total),
    firstApproved: int(w.first_approved),
  }
}

/** Turns the function's JSON into typed numbers; anything missing reads as zero or none. */
export function parseThroughput(value: unknown, days = 30): Throughput {
  const root = obj(value)
  const waiting = obj(root.waiting)
  return {
    days: int(root.days) || days,
    current: readPeriod(root.current),
    previous: readPeriod(root.previous),
    waiting: { count: int(waiting.count), oldestSeconds: seconds(waiting.oldest_seconds) },
    reviewers: (Array.isArray(root.reviewers) ? root.reviewers : []).map((r) => {
      const row = obj(r)
      return {
        id: String(row.id ?? ""),
        name: typeof row.name === "string" && row.name ? row.name : "Former reviewer",
        decisions: int(row.decisions),
        medianSeconds: seconds(row.median_seconds),
      }
    }),
  }
}

/** True when nothing has been decided in either window. */
export function hasNoDecisions(t: Throughput): boolean {
  return t.current.reviewed === 0 && t.previous.reviewed === 0
}

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/**
 * A length of time, short and plain: "Under 1 min", "45 min", "3 h 20 min", "1 day 4 h",
 * "2 days". Under 3 days the leftover hours still matter, so they're shown.
 */
export function formatDuration(totalSeconds: number | null): string {
  if (totalSeconds === null || !Number.isFinite(totalSeconds)) return "None yet"
  const s = Math.max(0, totalSeconds)
  if (s < MINUTE) return "Under 1 min"
  if (s < HOUR) return `${Math.floor(s / MINUTE)} min`
  if (s < DAY) {
    const hours = Math.floor(s / HOUR)
    const minutes = Math.floor((s % HOUR) / MINUTE)
    return minutes ? `${hours} h ${minutes} min` : `${hours} h`
  }
  const days = Math.floor(s / DAY)
  const hours = Math.floor((s % DAY) / HOUR)
  const dayText = `${days} ${days === 1 ? "day" : "days"}`
  return days < 3 && hours ? `${dayText} ${hours} h` : dayText
}

/** "62%", or "None yet" when nothing had a first decision. */
export function formatRate(approved: number, total: number): string {
  if (total <= 0) return "None yet"
  return `${Math.round((approved / total) * 100)}%`
}

/** "8 of 13 were approved on their first review." */
export function firstTimeDetail(w: Period): string {
  if (w.firstTotal === 0) return "Nothing had a first decision."
  return `${w.firstApproved} of ${w.firstTotal} were approved on their first review.`
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US")
}

/** "Oldest has waited 2 days", or a calm line when nothing is waiting. */
export function waitingDetail(waiting: Throughput["waiting"]): string {
  if (waiting.count === 0 || waiting.oldestSeconds === null) return "Nothing is waiting."
  return `Oldest has waited ${formatDuration(waiting.oldestSeconds)}.`
}
