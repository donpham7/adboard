import { describe, expect, it } from "vitest"

import { CHECK_STOPPED_AFTER_MS, runStatus } from "@/lib/checks/stale"

const now = Date.parse("2026-12-19T12:00:00Z")
const ago = (ms: number) => new Date(now - ms).toISOString()

describe("runStatus (a check that runs after Send)", () => {
  it("shows a check that's still running as running", () => {
    expect(runStatus({ status: "running", started_at: ago(30_000), created_at: ago(30_000) }, now)).toBe("running")
  })

  it("shows a check stuck running for over 10 minutes as failed", () => {
    expect(runStatus({ status: "running", started_at: ago(CHECK_STOPPED_AFTER_MS + 1), created_at: ago(CHECK_STOPPED_AFTER_MS + 1) }, now)).toBe("failed")
  })

  it("times a retried check from when it was retried", () => {
    expect(runStatus({ status: "running", started_at: ago(5_000), created_at: ago(60 * 60_000) }, now)).toBe("running")
  })

  it("uses when the run was made if it never started", () => {
    expect(runStatus({ status: "pending", started_at: null, created_at: ago(CHECK_STOPPED_AFTER_MS + 1) }, now)).toBe("failed")
  })

  it("leaves finished checks alone", () => {
    expect(runStatus({ status: "done", started_at: ago(60 * 60_000), created_at: ago(60 * 60_000) }, now)).toBe("done")
  })
})
