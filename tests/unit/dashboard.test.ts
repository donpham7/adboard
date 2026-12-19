import { describe, expect, it } from "vitest"

import {
  firstTimeDetail,
  formatDuration,
  formatRate,
  hasNoDecisions,
  parseThroughput,
  waitingDetail,
} from "@/lib/dashboard/throughput"

const MIN = 60
const HOUR = 60 * MIN
const DAY = 24 * HOUR

describe("durations in plain words", () => {
  it("says minutes under an hour", () => {
    expect(formatDuration(20)).toBe("Under 1 min")
    expect(formatDuration(45 * MIN + 30)).toBe("45 min")
  })

  it("says hours and minutes under a day", () => {
    expect(formatDuration(3 * HOUR + 20 * MIN)).toBe("3 h 20 min")
    expect(formatDuration(5 * HOUR)).toBe("5 h")
  })

  it("keeps the hours for the first few days, then just days", () => {
    expect(formatDuration(DAY + 4 * HOUR)).toBe("1 day 4 h")
    expect(formatDuration(2 * DAY)).toBe("2 days")
    expect(formatDuration(5 * DAY + 7 * HOUR)).toBe("5 days")
  })

  it("says none yet when there's nothing to measure", () => {
    expect(formatDuration(null)).toBe("None yet")
  })
})

describe("first-time approval", () => {
  it("rounds to a whole percent", () => {
    expect(formatRate(8, 13)).toBe("62%")
    expect(formatRate(3, 3)).toBe("100%")
  })

  it("doesn't divide by zero", () => {
    expect(formatRate(0, 0)).toBe("None yet")
    expect(firstTimeDetail({ reviewed: 0, medianSeconds: null, firstTotal: 0, firstApproved: 0 })).toBe(
      "Nothing had a first decision.",
    )
  })

  it("says the counts behind the rate", () => {
    expect(firstTimeDetail({ reviewed: 20, medianSeconds: 1, firstTotal: 13, firstApproved: 8 })).toBe(
      "8 of 13 were approved on their first review.",
    )
  })
})

describe("reading the database's numbers", () => {
  const sample = {
    days: 30,
    current: { reviewed: 3, median_seconds: 86400, first_total: 2, first_approved: 1 },
    previous: { reviewed: 2, median_seconds: 302400, first_total: 2, first_approved: 1 },
    waiting: { count: 2, oldest_seconds: 172800.4 },
    reviewers: [{ id: "r1", name: "Priya Nair", decisions: 2, median_seconds: 93600 }],
  }

  it("keeps every number", () => {
    const t = parseThroughput(sample)
    expect(t.current).toEqual({ reviewed: 3, medianSeconds: 86400, firstTotal: 2, firstApproved: 1 })
    expect(t.previous.medianSeconds).toBe(302400)
    expect(t.waiting).toEqual({ count: 2, oldestSeconds: 172800.4 })
    expect(t.reviewers).toEqual([{ id: "r1", name: "Priya Nair", decisions: 2, medianSeconds: 93600 }])
    expect(hasNoDecisions(t)).toBe(false)
    expect(waitingDetail(t.waiting)).toBe("Oldest has waited 2 days.")
  })

  it("treats a missing or empty answer as no decisions", () => {
    const t = parseThroughput(null)
    expect(t.days).toBe(30)
    expect(t.current.reviewed).toBe(0)
    expect(t.current.medianSeconds).toBeNull()
    expect(t.reviewers).toEqual([])
    expect(hasNoDecisions(t)).toBe(true)
    expect(waitingDetail(t.waiting)).toBe("Nothing is waiting.")
  })
})
