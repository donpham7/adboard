import { describe, expect, it } from "vitest"

import {
  cleanList,
  draftParams,
  emptyDraft,
  linesToList,
  parseRuleDraft,
  ruleIdFromTitle,
  ruleSummary,
  ruleToDraft,
  scopeSummary,
  type RuleRow,
} from "@/lib/rules/form"

const valid = {
  ...emptyDraft(),
  title: "Promises no credit check",
  regulation: "UDAAP",
  severity: "high",
  description: "Every applicant gets a credit check.",
  phrases: ["no credit check"],
}

describe("rule ids", () => {
  it("makes a readable id from the title", () => {
    expect(ruleIdFromTitle("Promises “no credit check”!", [])).toBe("PROMISES_NO_CREDIT_CHECK")
  })
  it("adds a number when the id is taken", () => {
    expect(ruleIdFromTitle("No fees", ["NO_FEES", "NO_FEES_2"])).toBe("NO_FEES_3")
  })
  it("always starts with a letter and fits the database's pattern", () => {
    const id = ruleIdFromTitle("0% intro APR", [])
    expect(id).toBe("RULE_0_INTRO_APR")
    expect(ruleIdFromTitle("é", [])).toMatch(/^[A-Z][A-Z0-9_]{2,63}$/)
    expect(ruleIdFromTitle("x".repeat(200), []).length).toBeLessThanOrEqual(64)
  })
})

describe("lists", () => {
  it("one per line, trimmed, without repeats", () => {
    expect(linesToList(" Guaranteed  approval\n\nguaranteed approval\nPre-approved ")).toEqual([
      "Guaranteed approval",
      "Pre-approved",
    ])
    expect(cleanList(["", "  "])).toEqual([])
  })
})

describe("checking the form", () => {
  it("accepts a complete rule and cleans it", () => {
    const parsed = parseRuleDraft({ ...valid, title: "  Promises   no credit check ", products: ["credit_card", "bogus"] })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.draft.title).toBe("Promises no credit check")
    expect(parsed.draft.products).toEqual(["credit_card"])
    expect(draftParams(parsed.draft)).toEqual({ phrases: ["no credit check"] })
  })

  it("says what's missing in plain words", () => {
    const parsed = parseRuleDraft({ ...emptyDraft() })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.title).toBe("Give the rule a name.")
    expect(parsed.errors.phrases).toBe("Add at least one word or phrase.")
    expect(parsed.errors.regulation).toBeDefined()
    expect(parsed.errors.description).toBeDefined()
  })

  it("only lets people create 'words not allowed' and 'words required' rules", () => {
    expect(parseRuleDraft({ ...valid, kind: "required_phrase" }).ok).toBe(true)
    for (const kind of ["trigger_companion", "ai", "manual", "product_terms"]) {
      const parsed = parseRuleDraft({ ...valid, kind })
      expect(parsed.ok).toBe(false)
      if (!parsed.ok) expect(parsed.errors.kind).toBe("Choose what the rule checks.")
    }
  })

  it("keeps patterns like {rate} out of plain word rules", () => {
    const parsed = parseRuleDraft({ ...valid, phrases: ["{rate}"] })
    expect(parsed.ok).toBe(false)
  })

  it("doesn't check the words of rules whose kind is fixed", () => {
    const parsed = parseRuleDraft({ ...valid, kind: "product_terms", phrases: [] }, { fixedKind: true })
    expect(parsed.ok).toBe(true)
  })

  it("keeps only real flag ids for suggested rules", () => {
    const id = "6f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f"
    const parsed = parseRuleDraft({ ...valid, sourceFlagIds: [id, id, "nope"] })
    expect(parsed.ok && parsed.draft.sourceFlagIds).toEqual([id])
  })
})

const row = (over: Partial<RuleRow>): RuleRow => ({
  id: "X_RULE",
  title: "T",
  regulation: "Reg Z",
  citation: null,
  description: "Explains it.",
  suggested_fix: null,
  severity: "high",
  kind: "banned_phrase",
  params: { phrases: ["guaranteed approval"] },
  products: [],
  channels: [],
  content_types: [],
  workspace_kinds: [],
  active: true,
  ...over,
})

describe("reading rules back", () => {
  it("describes each kind in a plain line", () => {
    expect(ruleSummary(row({ params: { phrases: ["a", "b", "c", "d"] } }))).toBe("Flags “a”, “b”, “c” and 1 more")
    expect(ruleSummary(row({ kind: "required_phrase", params: { phrases: ["NMLS", "NMLS ID"] } }))).toBe(
      "Must say one of “NMLS”, “NMLS ID”",
    )
    expect(
      ruleSummary(row({ kind: "trigger_companion", params: { triggers: ["{payment}"], companions: ["APR"], window: 20 } })),
    ).toBe("When it mentions a payment amount (like $199/mo), it must say “APR” within 20 words")
    expect(ruleSummary(row({ kind: "product_terms", params: { measure: "amount" } }))).toMatch(/Loan amounts/)
    expect(ruleSummary(row({ kind: "ai", params: {} }))).toBe("Explains it.")
  })

  it("says where a rule applies", () => {
    const labels = { product: { credit_card: "Credit card" }, channel: { email: "Email" } }
    expect(scopeSummary(row({}), labels)).toBe("Everywhere")
    expect(scopeSummary(row({ products: ["credit_card"], channels: ["email"], workspace_kinds: ["affiliate"] }), labels)).toBe(
      "Credit card · Email · Partner ads",
    )
  })

  it("loads a rule into the form and back unchanged", () => {
    const rule = row({ kind: "required_phrase", params: { phrases: ["NMLS", "NMLS ID"] } })
    const draft = ruleToDraft(rule)
    expect(draft.kind).toBe("required_phrase")
    const parsed = parseRuleDraft(draft)
    expect(parsed.ok && draftParams(parsed.draft)).toEqual(rule.params)
  })

  it("keeps starter 'needs wording nearby' rules editable as fixed rules", () => {
    const rule = row({ kind: "trigger_companion", params: { triggers: ["{rate}"], companions: ["APR"], window: 20 } })
    const parsed = parseRuleDraft({ ...ruleToDraft(rule), kind: rule.kind, title: "Rate without the APR" }, { fixedKind: true })
    expect(parsed.ok && parsed.draft.title).toBe("Rate without the APR")
  })
})
