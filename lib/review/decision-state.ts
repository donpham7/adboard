/** Flag statuses (data names); the screen says To review, Confirmed, Fixed, Dismissed, No longer applies. */
export type FlagStatus = "open" | "confirmed" | "dismissed" | "resolved" | "outdated"

/** Closed flags don't block anything and hide behind "Show closed". */
export function isClosed(status: FlagStatus) {
  return status === "dismissed" || status === "resolved" || status === "outdated"
}

export type ReviewProgress = {
  total: number
  /** Decided: anything not To review. */
  reviewed: number
  toReview: number
  confirmed: number
  closed: number
}

export function reviewProgress(flags: { status: FlagStatus }[]): ReviewProgress {
  const toReview = flags.filter((f) => f.status === "open").length
  const confirmed = flags.filter((f) => f.status === "confirmed").length
  return {
    total: flags.length,
    reviewed: flags.length - toReview,
    toReview,
    confirmed,
    closed: flags.length - toReview - confirmed,
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export type DecisionState = {
  /** The one filled button: a flag's Confirm, Request changes, or Approve. */
  next: "flag" | "request_changes" | "approve"
  /** Why Approve is locked, in plain words; null when it can be approved. */
  approveBlocked: string | null
  /** Why Request changes is locked; null when it can be sent. */
  requestBlocked: string | null
}

/**
 * What the reviewer can decide now (design: DecisionButtons). Approve needs every flag closed
 * and no check running; Request changes needs every flag reviewed and at least one confirmed.
 */
export function decisionState(progress: ReviewProgress, checkRunning: boolean): DecisionState {
  const left: string[] = []
  if (progress.toReview) left.push(plural(progress.toReview, "flag to review", "flags to review"))
  if (progress.confirmed) left.push(plural(progress.confirmed, "issue to fix", "issues to fix"))

  const approveBlocked = checkRunning
    ? "Waiting for the check to finish"
    : left.length
      ? left.join(", ")
      : null
  const requestBlocked = progress.toReview
    ? `Review every flag first (${plural(progress.toReview, "left", "left")})`
    : progress.confirmed === 0
      ? "Confirm at least one flag to send it back"
      : null

  const next = progress.toReview ? "flag" : progress.confirmed ? "request_changes" : "approve"
  return { next, approveBlocked, requestBlocked }
}

/**
 * The flag to select after one is decided: the next To review flag after it in reading
 * order, wrapping around; null when none are left.
 */
export function nextToReview<T extends { id: string; status: FlagStatus }>(
  flags: T[],
  afterId: string | null,
): string | null {
  const open = (f: T) => f.status === "open" && f.id !== afterId
  const from = afterId ? flags.findIndex((f) => f.id === afterId) : -1
  const after = flags.slice(from + 1).find(open)
  return (after ?? flags.slice(0, Math.max(from, 0)).find(open))?.id ?? null
}
