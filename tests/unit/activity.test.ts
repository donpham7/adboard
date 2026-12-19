import { describe, expect, it } from "vitest"

import { toActivityItems, type ActivityContext, type ActivityEvent } from "@/lib/review/activity"

const DANA = "11111111-1111-1111-1111-111111111111"
const PRIYA = "22222222-2222-2222-2222-222222222222"
const SAM = "33333333-3333-3333-3333-333333333333"
const STRANGER = "99999999-9999-9999-9999-999999999999"
const V1 = "v1"
const V2 = "v2"

const ctx: ActivityContext = {
  people: new Map([
    [DANA, "Dana Reyes"],
    [PRIYA, "Priya Nair"],
    [SAM, "Sam Lee"],
  ]),
  flags: new Map([
    ["f2", { number: 2, title: "Promises guaranteed approval" }],
    ["f4", { number: 4, title: "Something else" }],
    ["f-unnumbered", { number: null, title: "Lender not named" }],
  ]),
  versions: new Map([
    [V1, 1],
    [V2, 2],
  ]),
}

let nextId = 1
function event(action: string, fields: Partial<ActivityEvent> = {}): ActivityEvent {
  const id = fields.id ?? nextId++
  return {
    id,
    occurred_at: `2026-12-18T10:${String(id).padStart(2, "0")}:00Z`,
    action,
    actor_id: PRIYA,
    actor_kind: "user",
    version_id: null,
    flag_id: null,
    metadata: null,
    ...fields,
  }
}
const system = (action: string, fields: Partial<ActivityEvent> = {}) =>
  event(action, { actor_id: null, actor_kind: "system", ...fields })

/** "Priya Nair confirmed flag 2: …" — the bold name plus the rest, as people read it. */
const sentences = (events: ActivityEvent[], context = ctx) =>
  toActivityItems(events, context).map((i) => (i.who ? `${i.who} ${i.text}` : i.text))

describe("activity feed sentences", () => {
  it("tells the submission's story in plain sentences", () => {
    expect(
      sentences([
        event("submission.created", { actor_id: DANA }),
        event("submission.submitted", { actor_id: DANA, version_id: V1, metadata: { version_number: 1, note: null } }),
        event("submission.claimed"),
        event("flag.confirmed", { flag_id: "f2" }),
        event("review.changes_requested", { version_id: V1, metadata: { note: "Fix the rate." } }),
        event("submission.version_created", { actor_id: DANA, version_id: V2, metadata: { version_number: 2, note: "Rate fixed." } }),
        event("review.approved", { version_id: V2 }),
      ]),
    ).toEqual([
      "Dana Reyes started a draft",
      "Dana Reyes sent version 1 for review",
      "Priya Nair started reviewing",
      "Priya Nair confirmed flag 2: Promises guaranteed approval",
      "Priya Nair requested changes",
      "Dana Reyes sent version 2 for review",
      "Priya Nair approved version 2",
    ])
  })

  it("shows the dismiss reason under the sentence", () => {
    const [item] = toActivityItems(
      [event("flag.dismissed", { flag_id: "f2", metadata: { from: "open", reason: "The offer really is guaranteed." } })],
      ctx,
    )
    expect(item.who).toBe("Priya Nair")
    expect(item.text).toBe("dismissed flag 2: Promises guaranteed approval")
    expect(item.detail).toBe("The offer really is guaranteed.")
    expect(item.icon).toBe("dismissed")
  })

  it("carries the sender's note and the reviewer's decision note as detail", () => {
    const items = toActivityItems(
      [
        event("submission.submitted", { actor_id: DANA, metadata: { version_number: 1, note: "Goes out Monday." } }),
        event("review.rejected", { metadata: { note: "We can't run this offer." } }),
        event("review.approved", { version_id: V1 }),
      ],
      ctx,
    )
    expect(items.map((i) => i.detail)).toEqual(["Goes out Monday.", "We can't run this offer.", null])
    expect(items[1].text).toBe("rejected it")
  })

  it("says who an item was assigned to, or that it was unassigned", () => {
    expect(
      sentences([
        event("submission.assigned", { metadata: { from: null, to: SAM } }),
        event("submission.assigned", { metadata: { from: SAM, to: null } }),
      ]),
    ).toEqual(["Priya Nair assigned it to Sam Lee", "Priya Nair unassigned it"])
  })

  it("folds the automatic check's flags into one sentence", () => {
    const items = toActivityItems(
      [
        system("check.completed", { version_id: V1, metadata: { stage: "rules", flags: 3 } }),
        system("flag.created", { version_id: V1, flag_id: "f2", metadata: { source: "rule", rule_id: "A" } }),
        system("flag.created", { version_id: V1, flag_id: "f4", metadata: { source: "rule", rule_id: "B" } }),
        system("flag.created", { version_id: V1, flag_id: "fx", metadata: { source: "rule", rule_id: "C" } }),
      ],
      ctx,
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ who: null, text: "Automatic check found 3 issues", icon: "check" })
  })

  it("counts the check's flags when its event doesn't say", () => {
    expect(
      sentences([
        system("check.completed", { version_id: V1 }),
        system("flag.created", { version_id: V1, flag_id: "f2" }),
        event("submission.claimed"),
        system("check.completed", { version_id: V2 }),
        system("check.completed", { version_id: V2, metadata: { flags: 1 } }),
      ]),
    ).toEqual([
      "Automatic check found 1 issue",
      "Priya Nair started reviewing",
      "Automatic check found no issues",
      "Automatic check found 1 issue",
    ])
  })

  it("says when the check didn't finish", () => {
    expect(sentences([system("check.failed", { metadata: { stage: "rules", error: "boom" } })])).toEqual([
      "The automatic check didn’t finish",
    ])
  })

  it("lists a flag a reviewer added by hand", () => {
    expect(sentences([event("flag.created", { flag_id: "f4", metadata: { rule_id: "X", source: "manual" } })])).toEqual([
      "Priya Nair added flag 4: Something else",
    ])
  })

  it("says who suggested wording for a flag", () => {
    expect(sentences([event("flag.wording_changed", { flag_id: "f2" })])).toEqual([
      "Priya Nair suggested wording for flag 2: Promises guaranteed approval",
    ])
  })

  it("says when Claude wrote the wording for a flag a reviewer added", () => {
    expect(
      sentences([event("flag.wording_changed", { flag_id: "f2", actor_id: null, actor_kind: "system", metadata: { by: "claude" } })]),
    ).toEqual(["Claude suggested wording for flag 2: Promises guaranteed approval"])
  })

  it("falls back to 'a flag' and 'Someone' when it can't name them", () => {
    expect(
      sentences([
        event("flag.reopened", { flag_id: "f-missing" }),
        event("flag.comment_added", { actor_id: STRANGER, flag_id: "f2" }),
        event("submission.assigned", { metadata: { to: STRANGER } }),
        event("flag.confirmed", { flag_id: "f-unnumbered" }),
      ]),
    ).toEqual([
      "Priya Nair reopened a flag",
      "Someone replied on flag 2: Promises guaranteed approval",
      "Priya Nair assigned it to someone",
      "Priya Nair confirmed the “Lender not named” flag",
    ])
  })

  it("calls the reader 'you'", () => {
    expect(
      sentences(
        [event("submission.claimed", { actor_id: SAM }), event("submission.assigned", { actor_id: PRIYA, metadata: { to: SAM } })],
        { ...ctx, viewerId: SAM },
      ),
    ).toEqual(["You started reviewing", "Priya Nair assigned it to you"])
  })

  it("puts the oldest first, whatever order the events arrive in", () => {
    const items = toActivityItems(
      [
        event("review.approved", { id: 30, version_id: V1 }),
        event("submission.created", { id: 10, actor_id: DANA }),
        event("submission.claimed", { id: 20 }),
      ],
      ctx,
    )
    expect(items.map((i) => i.id)).toEqual(["10", "20", "30"])
    expect(items[0].time).toBe("2026-12-18T10:10:00Z")
  })

  it("leaves out deleted drafts and keeps unknown actions neutral", () => {
    expect(sentences([event("submission.deleted_draft", { actor_id: DANA }), event("something.new")])).toEqual([
      "Priya Nair made a change",
    ])
  })
})
