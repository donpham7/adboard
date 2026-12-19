import { describe, expect, it } from "vitest"

import { matchByQuote, matchRuleFlags, samePlace, toOutdate, type PreviousFlag } from "@/lib/checks/carry"
import type { Finding } from "@/lib/rules/engine"

const flag = (over: Partial<PreviousFlag>): PreviousFlag => ({
  id: "f1",
  ruleId: "GUARANTEED",
  source: "rule",
  status: "confirmed",
  quote: "guaranteed approval",
  explanation: "",
  ...over,
})
const finding = (over: Partial<Finding>): Finding => ({
  ruleId: "GUARANTEED",
  start: 10,
  end: 29,
  quote: "Guaranteed  Approval",
  explanation: "",
  suggestedFix: null,
  ...over,
})

describe("matchRuleFlags", () => {
  it("carries a flag with the same rule and words, ignoring case and spacing", () => {
    const r = matchRuleFlags([flag({})], [finding({})])
    expect(r.carried).toHaveLength(1)
    expect(r.remaining).toEqual([])
    expect(r.gone).toEqual([])
  })

  it("outdates a flag whose words are gone, and keeps new findings new", () => {
    const r = matchRuleFlags([flag({})], [finding({ ruleId: "RATE", quote: "2.99%" })])
    expect(r.gone.map((f) => f.id)).toEqual(["f1"])
    expect(r.remaining.map((f) => f.ruleId)).toEqual(["RATE"])
  })

  it("carries missing-wording flags while the wording is still missing", () => {
    const r = matchRuleFlags([flag({ ruleId: "NMLS", quote: null })], [finding({ ruleId: "NMLS", quote: null, start: null, end: null })])
    expect(r.carried).toHaveLength(1)
  })

  it("matches each finding to one flag only", () => {
    const r = matchRuleFlags([flag({ id: "a" }), flag({ id: "b" })], [finding({})])
    expect(r.carried.map((c) => c.flag.id)).toEqual(["a"])
    expect(r.gone.map((f) => f.id)).toEqual(["b"])
  })
})

describe("matchByQuote", () => {
  const text = "Everyone qualifies, so apply today."
  it("carries flags whose words are still there, or that were about the whole ad", () => {
    const [kept, whole, gone] = matchByQuote(
      [flag({ quote: "apply today" }), flag({ quote: null }), flag({ quote: "no credit check" })],
      text,
    )
    expect(kept).toMatchObject({ quote: "apply today", start: 23 })
    expect(whole).toEqual({ start: null, end: null, quote: null })
    expect(gone).toBe("gone")
  })
})

describe("toOutdate", () => {
  it("outdates only flags still waiting on someone", () => {
    const out = toOutdate([
      flag({ id: "o", status: "open" }),
      flag({ id: "c", status: "confirmed" }),
      flag({ id: "d", status: "dismissed" }),
      flag({ id: "r", status: "resolved" }),
    ])
    expect(out.map((f) => f.id)).toEqual(["o", "c"])
  })
})

describe("samePlace", () => {
  it("overlapping ranges are the same place; whole-ad flags match each other", () => {
    expect(samePlace({ start: 0, end: 10, quote: null }, { start: 5, end: 15, quote: null })).toBe(true)
    expect(samePlace({ start: 0, end: 5, quote: null }, { start: 5, end: 9, quote: null })).toBe(false)
    expect(samePlace({ start: null, end: null, quote: null }, { start: null, end: null, quote: null })).toBe(true)
    expect(samePlace({ start: null, end: null, quote: null }, { start: 1, end: 2, quote: null })).toBe(false)
  })
})
