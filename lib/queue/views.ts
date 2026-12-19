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
