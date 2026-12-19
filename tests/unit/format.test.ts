import { describe, expect, it } from "vitest"

import { formatAge, formatWhen } from "@/lib/format"

const now = new Date(2026, 11, 18, 15, 0)
const ago = (ms: number) => new Date(now.getTime() - ms)
const MIN = 60_000
const HOUR = 60 * MIN

describe("when something happened", () => {
  it("reads like speech for today", () => {
    expect(formatWhen(ago(20_000), now)).toBe("Just now")
    expect(formatWhen(ago(MIN), now)).toBe("1 minute ago")
    expect(formatWhen(ago(45 * MIN), now)).toBe("45 minutes ago")
    expect(formatWhen(ago(3 * HOUR), now)).toBe("3 hours ago")
  })

  it("says Yesterday, then the date", () => {
    expect(formatWhen(new Date(2026, 11, 17, 9, 0), now)).toBe("Yesterday")
    expect(formatWhen(new Date(2026, 2, 3), now)).toBe("Mar 3")
    expect(formatWhen(new Date(2025, 2, 3), now)).toBe("Mar 3, 2025")
  })
})

describe("how long something has waited", () => {
  it("gives a short age", () => {
    expect(formatAge(ago(10_000), now)).toBe("Just now")
    expect(formatAge(ago(45 * MIN), now)).toBe("45 min")
    expect(formatAge(ago(HOUR), now)).toBe("1 hour")
    expect(formatAge(ago(26 * HOUR), now)).toBe("1 day")
    expect(formatAge(ago(72 * HOUR), now)).toBe("3 days")
  })
})
