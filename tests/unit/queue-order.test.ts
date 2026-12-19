import { describe, expect, it } from "vitest"

import { compareQueueItems, isOverdue, type QueueItem } from "@/lib/queue/views"

const now = new Date("2026-12-18T15:00:00Z")
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()

describe("queue order", () => {
  it("puts overdue work first, then the riskiest, then the oldest", () => {
    const items: QueueItem[] = [
      { id: "new-low", risk: 2, waitingSince: hoursAgo(1) },
      { id: "new-high", risk: 9, waitingSince: hoursAgo(2) },
      { id: "unscored", risk: null, waitingSince: hoursAgo(5) },
      { id: "overdue-low", risk: 1, waitingSince: hoursAgo(60) },
      { id: "old-low", risk: 2, waitingSince: hoursAgo(10) },
    ]
    const order = [...items].sort((a, b) => compareQueueItems(a, b, now)).map((i) => i.id)
    expect(order).toEqual(["overdue-low", "new-high", "old-low", "new-low", "unscored"])
  })

  it("counts work as overdue after two days", () => {
    expect(isOverdue(hoursAgo(47), now)).toBe(false)
    expect(isOverdue(hoursAgo(49), now)).toBe(true)
  })
})
