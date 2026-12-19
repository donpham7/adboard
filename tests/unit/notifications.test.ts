import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("no database in unit tests")
  },
}))

import {
  assignedMessage,
  commentMessage,
  decisionMessage,
  isInAppPath,
  prepareNotifications,
  quoted,
  versionSentMessage,
} from "@/lib/notifications/messages"
import { notify } from "@/lib/notifications/notify"

const row = (userId: string, overrides: Partial<{ title: string; body: string; url: string }> = {}) => ({
  userId,
  title: "New reply",
  body: "Priya Nair replied to an issue on “Holiday card email”.",
  url: "/submissions/s1",
  ...overrides,
})

describe("who gets a notification", () => {
  it("never tells people about their own action", () => {
    const rows = prepareNotifications([row("priya"), row("sam")], "priya")
    expect(rows.map((r) => r.userId)).toEqual(["sam"])
  })

  it("tells each person once, even if they're in the thread and sent the ad", () => {
    const rows = prepareNotifications([row("sam"), row("marcus"), row("sam")], "priya")
    expect(rows.map((r) => r.userId)).toEqual(["sam", "marcus"])
  })

  it("tells everyone when the system acted", () => {
    expect(prepareNotifications([row("sam"), row("priya")], null)).toHaveLength(2)
  })

  it("drops links that would leave the app", () => {
    const rows = prepareNotifications(
      [
        row("a", { url: "https://evil.example" }),
        row("b", { url: "//evil.example" }),
        row("c", { url: "/\\evil.example" }),
        row("d", { url: "submissions/s1" }),
        row("e"),
      ],
      null,
    )
    expect(rows.map((r) => r.userId)).toEqual(["e"])
  })

  it("drops rows with no recipient or no text", () => {
    expect(prepareNotifications([row(""), row("a", { title: "  " })], null)).toEqual([])
  })
})

describe("in-app links", () => {
  it("accepts paths on this site", () => {
    expect(isInAppPath("/submissions/abc")).toBe(true)
    expect(isInAppPath("/")).toBe(true)
  })
  it("refuses other sites", () => {
    expect(isInAppPath("https://x.test")).toBe(false)
    expect(isInAppPath("//x.test")).toBe(false)
    expect(isInAppPath("/\\x.test")).toBe(false)
    expect(isInAppPath("javascript:alert(1)")).toBe(false)
  })
})

describe("what notifications say", () => {
  it("puts the ad's title in curly quotes and shortens very long ones", () => {
    expect(quoted("Holiday card email")).toBe("“Holiday card email”")
    const long = quoted("A".repeat(200))
    expect(long.length).toBeLessThanOrEqual(82)
    expect(long.endsWith("…”")).toBe(true)
  })

  it("names who assigned it", () => {
    expect(assignedMessage("Dana Ortiz", "Holiday card email")).toEqual({
      title: "Assigned to you",
      body: "Dana Ortiz gave you “Holiday card email” to review.",
    })
  })

  it("says which version is ready", () => {
    expect(versionSentMessage("Sam Lee", "Holiday card email", 1)).toEqual({
      title: "Ready for review",
      body: "Sam Lee sent “Holiday card email” for review.",
    })
    expect(versionSentMessage("Sam Lee", "Holiday card email", 2)).toEqual({
      title: "Version 2 is ready for review",
      body: "Sam Lee sent version 2 of “Holiday card email”.",
    })
  })

  it("says how many issues came back", () => {
    expect(decisionMessage("Priya Nair", "Holiday card email", "changes_requested", 2)).toEqual({
      title: "Changes requested",
      body: "Priya Nair sent back “Holiday card email” with 2 issues to fix.",
    })
    expect(decisionMessage("Priya Nair", "Holiday card email", "changes_requested", 1).body).toBe(
      "Priya Nair sent back “Holiday card email” with 1 issue to fix.",
    )
    expect(decisionMessage("Priya Nair", "Holiday card email", "changes_requested").body).toBe(
      "Priya Nair sent back “Holiday card email” with changes to make.",
    )
  })

  it("words approvals and rejections plainly", () => {
    expect(decisionMessage("Priya Nair", "Holiday card email", "approved")).toEqual({
      title: "Approved",
      body: "Priya Nair approved “Holiday card email”. It’s cleared to go out.",
    })
    expect(decisionMessage("Priya Nair", "Holiday card email", "rejected")).toEqual({
      title: "Rejected",
      body: "Priya Nair rejected “Holiday card email”. Open it to see why.",
    })
  })

  it("names who replied", () => {
    expect(commentMessage("Sam Lee", "Holiday card email")).toEqual({
      title: "New reply",
      body: "Sam Lee replied to an issue on “Holiday card email”.",
    })
  })
})

describe("sending", () => {
  it("writes only the rows that pass, in the table's shape", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    const sent = await notify([row("priya"), row("sam"), row("sam")], "priya", insert)
    expect(sent).toBe(1)
    expect(insert).toHaveBeenCalledWith([
      {
        user_id: "sam",
        title: "New reply",
        body: "Priya Nair replied to an issue on “Holiday card email”.",
        url: "/submissions/s1",
      },
    ])
  })

  it("doesn't write anything when only the actor would be told", async () => {
    const insert = vi.fn()
    expect(await notify([row("priya")], "priya", insert)).toBe(0)
    expect(insert).not.toHaveBeenCalled()
  })

  it("never throws when the write fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    await expect(notify([row("sam")], null, vi.fn().mockRejectedValue(new Error("down")))).resolves.toBe(0)
    await expect(notify([row("sam")], null, vi.fn().mockResolvedValue({ error: { message: "nope" } }))).resolves.toBe(
      0,
    )
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })
})
