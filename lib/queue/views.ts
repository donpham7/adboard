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
