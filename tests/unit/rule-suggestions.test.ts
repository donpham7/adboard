import { describe, expect, it } from "vitest"

import { foundLabel, groupSuggestions, quoteKey, trimQuote, type SuggestionFlag } from "@/lib/rules/suggestions"

const DANA = "11111111-1111-1111-1111-111111111111"
const PRIYA = "22222222-2222-2222-2222-222222222222"

let nextId = 1
function flag(fields: Partial<SuggestionFlag> = {}): SuggestionFlag {
  const id = `f${nextId++}`
  return {
    id,
    quote: "just $199/mo.",
    note: `Note on ${id}`,
    reviewerId: DANA,
    reviewerName: "Dana Reyes",
    submissionId: "s1",
    submissionTitle: "Spring promo",
    createdAt: "2026-12-01T10:00:00Z",
    ...fields,
  }
}

describe("matching flagged words", () => {
  it("treats case, spacing and surrounding punctuation as the same words", () => {
    expect(quoteKey("  Just   $199/mo. ")).toBe("just $199/mo")
    expect(quoteKey("“just $199/MO”")).toBe("just $199/mo")
    expect(quoteKey("just\n$199/mo!")).toBe("just $199/mo")
  })

  it("keeps signs that change the meaning", () => {
    expect(quoteKey("0% APR")).toBe("0% apr")
    expect(quoteKey("$0 down")).toBe("$0 down")
  })

  it("keeps the reviewer's own casing when trimming", () => {
    expect(trimQuote("  “Just $199/mo.” ")).toBe("Just $199/mo")
  })
})

describe("groupSuggestions", () => {
  it("puts flags about the same words in one suggestion", () => {
    const a = flag({ quote: "Just $199/mo." })
    const b = flag({ quote: "just  $199/mo" })
    const c = flag({ quote: "No credit check" })

    const groups = groupSuggestions([a, b, c])

    expect(groups).toHaveLength(2)
    const monthly = groups.find((g) => g.key === "just $199/mo")!
    expect(monthly.flagIds.sort()).toEqual([a.id, b.id].sort())
    expect(groups.find((g) => g.key === "no credit check")!.flagIds).toEqual([c.id])
  })

  it("counts times found and different reviewers", () => {
    const groups = groupSuggestions([
      flag({ reviewerId: DANA, reviewerName: "Dana Reyes" }),
      flag({ reviewerId: DANA, reviewerName: "Dana Reyes" }),
      flag({ reviewerId: PRIYA, reviewerName: "Priya Nair" }),
    ])

    expect(groups).toHaveLength(1)
    expect(groups[0].times).toBe(3)
    expect(groups[0].reviewers).toBe(2)
    expect(foundLabel(groups[0])).toBe("Found 3 times by 2 reviewers")
  })

  it("lists the newest note first and uses the newest wording", () => {
    const old = flag({ quote: "just $199/mo", note: "Older note", createdAt: "2026-11-01T00:00:00Z" })
    const recent = flag({ quote: "Just $199/mo.", note: "Newest note", createdAt: "2026-12-10T00:00:00Z" })
    const middle = flag({ note: "Middle note", createdAt: "2026-11-20T00:00:00Z" })

    const [group] = groupSuggestions([old, recent, middle])

    expect(group.notes.map((n) => n.text)).toEqual(["Newest note", "Middle note", "Older note"])
    expect(group.quote).toBe("Just $199/mo")
    expect(group.lastSeen).toBe("2026-12-10T00:00:00Z")
  })

  it("lists each submission once, most recently flagged first", () => {
    const [group] = groupSuggestions([
      flag({ submissionId: "s1", submissionTitle: "Spring promo", createdAt: "2026-12-01T00:00:00Z" }),
      flag({ submissionId: "s2", submissionTitle: "Partner email", createdAt: "2026-12-05T00:00:00Z" }),
      flag({ submissionId: "s1", submissionTitle: "Spring promo", createdAt: "2026-12-03T00:00:00Z" }),
    ])

    expect(group.submissions).toEqual([
      { id: "s2", title: "Partner email" },
      { id: "s1", title: "Spring promo" },
    ])
  })

  it("orders by most times found, then most recently seen", () => {
    const groups = groupSuggestions([
      flag({ quote: "once, recent", createdAt: "2026-12-15T00:00:00Z" }),
      flag({ quote: "once, older", createdAt: "2026-12-01T00:00:00Z" }),
      flag({ quote: "twice", createdAt: "2026-11-01T00:00:00Z" }),
      flag({ quote: "Twice.", createdAt: "2026-11-02T00:00:00Z" }),
    ])

    expect(groups.map((g) => g.key)).toEqual(["twice", "once, recent", "once, older"])
  })

  it("leaves out flags a rule was already made from", () => {
    const used = flag({ quote: "No credit check" })
    const stillOpen = flag({ quote: "no credit check" })
    const allUsed = flag({ quote: "Guaranteed" })

    const groups = groupSuggestions([used, stillOpen, allUsed], [used.id, allUsed.id])

    expect(groups).toHaveLength(1)
    expect(groups[0].flagIds).toEqual([stillOpen.id])
    expect(groups[0].times).toBe(1)
  })

  it("skips flags with no words to match", () => {
    expect(groupSuggestions([flag({ quote: "  " }), flag({ quote: "..." })])).toEqual([])
  })

  it("returns nothing when there are no flags", () => {
    expect(groupSuggestions([])).toEqual([])
  })
})

describe("foundLabel", () => {
  it("reads naturally for one or two", () => {
    expect(foundLabel({ times: 1, reviewers: 1 })).toBe("Found once by 1 reviewer")
    expect(foundLabel({ times: 2, reviewers: 1 })).toBe("Found twice by 1 reviewer")
  })
})
