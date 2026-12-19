import { describe, expect, it } from "vitest"

import { decisionState, isClosed, nextToReview, reviewProgress, type FlagStatus } from "@/lib/review/decision-state"

const flags = (...statuses: FlagStatus[]) => statuses.map((status, i) => ({ id: `f${i + 1}`, status }))

describe("review progress", () => {
  it("counts flags still to review, confirmed issues and closed ones", () => {
    expect(reviewProgress(flags("open", "confirmed", "dismissed", "outdated"))).toEqual({
      total: 4,
      reviewed: 3,
      toReview: 1,
      confirmed: 1,
      closed: 2,
    })
  })

  it("treats dismissed, fixed and no-longer-applies as closed", () => {
    expect(["dismissed", "resolved", "outdated"].every((s) => isClosed(s as FlagStatus))).toBe(true)
    expect(isClosed("confirmed")).toBe(false)
  })
})

describe("decisions", () => {
  it("keeps the next step on the flags while any wait for review", () => {
    const state = decisionState(reviewProgress(flags("open", "open", "confirmed")), false)
    expect(state.next).toBe("flag")
    expect(state.approveBlocked).toBe("2 flags to review, 1 issue to fix")
    expect(state.requestBlocked).toBe("Review every flag first (2 left)")
  })

  it("offers Request changes once every flag is reviewed and one is confirmed", () => {
    const state = decisionState(reviewProgress(flags("confirmed", "dismissed")), false)
    expect(state.next).toBe("request_changes")
    expect(state.requestBlocked).toBeNull()
    expect(state.approveBlocked).toBe("1 issue to fix")
  })

  it("offers Approve when every flag is closed, or there are none", () => {
    for (const list of [flags("dismissed", "outdated"), flags()]) {
      const state = decisionState(reviewProgress(list), false)
      expect(state.next).toBe("approve")
      expect(state.approveBlocked).toBeNull()
      expect(state.requestBlocked).toBe("Confirm at least one flag to send it back")
    }
  })

  it("locks Approve while a check is running", () => {
    expect(decisionState(reviewProgress(flags()), true).approveBlocked).toBe("Waiting for the check to finish")
  })
})

describe("next flag to review", () => {
  it("moves to the next one in reading order, skipping decided flags", () => {
    expect(nextToReview(flags("open", "confirmed", "open"), "f1")).toBe("f3")
  })

  it("wraps around to earlier flags", () => {
    expect(nextToReview(flags("open", "open", "confirmed"), "f2")).toBe("f1")
  })

  it("returns nothing when every flag is reviewed", () => {
    expect(nextToReview(flags("confirmed", "dismissed"), "f1")).toBeNull()
  })

  it("starts from the first open flag when nothing is selected", () => {
    expect(nextToReview(flags("confirmed", "open"), null)).toBe("f2")
  })
})
