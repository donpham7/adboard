import { describe, expect, it } from "vitest"

import { riskLevel } from "@/components/submissions/risk-score"
import {
  countFlags,
  flagCountText,
  flagSplitText,
  nextUpItem,
  whyNext,
  type FlagCounts,
} from "@/lib/queue/views"

const now = new Date("2026-12-18T15:00:00Z")
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()
const me = "me"
const noFlags: FlagCounts = { high: 0, medium: 0, low: 0, toReview: 0 }

type Row = { id: string; risk: number | null; waitingSince: string; assigneeId: string | null }
const row = (id: string, risk: number | null, hours: number, assigneeId: string | null): Row => ({
  id,
  risk,
  waitingSince: hoursAgo(hours),
  assigneeId,
})

describe("what's up next", () => {
  it("picks your own assigned work before anything unassigned", () => {
    const rows = [row("unassigned-overdue", 10, 80, null), row("mine-low", 2, 1, me)]
    expect(nextUpItem(rows, me, now)?.id).toBe("mine-low")
  })

  it("takes the next unassigned item when nothing is yours, never someone else's", () => {
    const rows = [row("theirs", 10, 80, "dana"), row("unassigned", 3, 2, null)]
    expect(nextUpItem(rows, me, now)?.id).toBe("unassigned")
  })

  it("puts overdue work first, then the riskiest, then the oldest", () => {
    expect(
      nextUpItem([row("risky", 9, 2, me), row("overdue", 1, 60, me)], me, now)?.id,
    ).toBe("overdue")
    expect(nextUpItem([row("low", 3, 30, null), row("risky", 8, 1, null)], me, now)?.id).toBe("risky")
    expect(nextUpItem([row("newer", 5, 2, null), row("older", 5, 20, null)], me, now)?.id).toBe("older")
  })

  it("has nothing up next when no work is yours or unassigned", () => {
    expect(nextUpItem([row("theirs", 9, 5, "dana")], me, now)).toBeNull()
    expect(nextUpItem([], me, now)).toBeNull()
  })
})

describe("why it's next", () => {
  it("says overdue work is overdue and how long it has waited", () => {
    const why = whyNext({ risk: 2, waitingSince: hoursAgo(72), flags: noFlags }, now)
    expect(why.overdue).toBe("Overdue, waiting 3 days")
    expect(why.reason).toBeNull()
  })

  it("names the risk and the flags left to review", () => {
    const flags = { high: 1, medium: 2, low: 0, toReview: 3 }
    expect(whyNext({ risk: 8, waitingSince: hoursAgo(2), flags }, now)).toEqual({
      overdue: null,
      reason: "High risk, 3 flags to review",
    })
    expect(
      whyNext({ risk: 5, waitingSince: hoursAgo(2), flags: { ...noFlags, low: 1, toReview: 1 } }, now).reason,
    ).toBe("Medium risk, 1 flag to review")
  })

  it("keeps both parts for overdue work that has flags", () => {
    const why = whyNext({ risk: 9, waitingSince: hoursAgo(50), flags: { ...noFlags, high: 1, toReview: 1 } }, now)
    expect(why).toEqual({ overdue: "Overdue, waiting 2 days", reason: "High risk, 1 flag to review" })
  })

  it("says it's ready for a decision when every flag has been looked at", () => {
    expect(whyNext({ risk: 2, waitingSince: hoursAgo(2), flags: { ...noFlags, medium: 1 } }, now).reason).toBe(
      "Ready for a decision",
    )
  })

  it("falls back to how long it has waited when nothing else stands out", () => {
    expect(whyNext({ risk: 2, waitingSince: hoursAgo(5), flags: noFlags }, now).reason).toBe("Waiting 5 hours")
    expect(whyNext({ risk: null, waitingSince: now.toISOString(), flags: noFlags }, now).reason).toBe(
      "Sent just now",
    )
  })
})

describe("flag counts", () => {
  const flag = (status: string, severity: "high" | "medium" | "low") => ({ status, rule: { severity } })

  it("counts flags to review and confirmed ones, and ignores the rest", () => {
    const counts = countFlags([
      flag("open", "high"),
      flag("confirmed", "medium"),
      flag("open", "medium"),
      flag("dismissed", "high"),
      flag("resolved", "low"),
      flag("outdated", "low"),
    ])
    expect(counts).toEqual({ high: 1, medium: 2, low: 0, toReview: 2 })
    expect(flagCountText(counts)).toBe("3 flags")
    expect(flagSplitText(counts)).toBe("1 high, 2 medium")
  })

  it("reads naturally for one flag and for none", () => {
    expect(flagCountText(countFlags([flag("open", "low")]))).toBe("1 flag")
    expect(flagCountText(countFlags([]))).toBe("None")
    expect(flagCountText(countFlags(null))).toBe("None")
  })
})

describe("risk levels", () => {
  it("bands 1–3 low, 4–6 medium, 7–10 high", () => {
    expect(riskLevel(1)).toBe("low")
    expect(riskLevel(3)).toBe("low")
    expect(riskLevel(4)).toBe("medium")
    expect(riskLevel(6)).toBe("medium")
    expect(riskLevel(7)).toBe("high")
    expect(riskLevel(10)).toBe("high")
  })

  it("has no level before a submission is scored", () => {
    expect(riskLevel(null)).toBeNull()
  })
})
