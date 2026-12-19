import { describe, expect, it } from "vitest"

import { applyFixes } from "@/lib/rich-text/apply-fixes"
import { extractText, type RichTextDoc } from "@/lib/rich-text/doc"

const p = (...content: RichTextDoc["content"] & object) => ({ type: "paragraph", content })
const t = (text: string, marks?: { type: string }[]) => (marks ? { type: "text", text, marks } : { type: "text", text })
const doc = (...content: object[]) => ({ type: "doc", content }) as RichTextDoc

/** Where `words` are in the document's plain text, as the check would report them. */
function at(d: RichTextDoc, words: string) {
  const start = extractText(d).text.indexOf(words)
  if (start < 0) throw new Error(`"${words}" not in the text`)
  return { start, end: start + words.length }
}

describe("applyFixes (sent-back copy with the suggested wording in)", () => {
  it("replaces the flagged words with the wording", () => {
    const ad = doc(p(t("ClearPath Loans")), p(t("Guaranteed approval for everyone!")))
    const { doc: fixed, applied } = applyFixes(ad, [{ id: "a", ...at(ad, "Guaranteed approval"), text: "Fast decisions" }])
    expect(extractText(fixed).text).toBe("ClearPath Loans\nFast decisions for everyone!")
    expect(applied).toEqual(["a"])
  })

  it("puts in several fixes in one paragraph without moving the others", () => {
    const ad = doc(p(t("Guaranteed approval - no credit check!")))
    const { doc: fixed, applied } = applyFixes(ad, [
      { id: "a", ...at(ad, "Guaranteed approval"), text: "Fast decisions" },
      { id: "b", ...at(ad, "no credit check"), text: "checking your rate won't affect your credit score" },
    ])
    expect(extractText(fixed).text).toBe("Fast decisions - checking your rate won't affect your credit score!")
    expect(applied.sort()).toEqual(["a", "b"])
  })

  it("handles words split across bold and plain text", () => {
    const ad = doc(p(t("Rates "), t("as low as", [{ type: "bold" }]), t(" 2.99% today")))
    const { doc: fixed } = applyFixes(ad, [{ id: "a", ...at(ad, "as low as 2.99%"), text: "from 8.99% APR" }])
    expect(extractText(fixed).text).toBe("Rates from 8.99% APR today")
    // No empty text nodes are left behind.
    expect(JSON.stringify(fixed)).not.toContain('"text":""')
  })

  it("adds missing wording as a new paragraph at the end", () => {
    const ad = doc(p(t("Apply today.")))
    const { doc: fixed, applied } = applyFixes(ad, [{ id: "a", append: "Loans are made by ClearPath Financial." }])
    expect(extractText(fixed).text).toBe("Apply today.\nLoans are made by ClearPath Financial.")
    expect(applied).toEqual(["a"])
  })

  it("skips words that cross into the next paragraph, and overlapping fixes", () => {
    const ad = doc(p(t("Fast loans")), p(t("for you")))
    const across = { start: 5, end: 14 } // "loans\nfor"
    const { doc: fixed, applied } = applyFixes(ad, [
      { id: "a", ...across, text: "x" },
      { id: "b", ...at(ad, "Fast loans"), text: "Quick loans" },
      { id: "c", ...at(ad, "loans"), text: "credit" },
    ])
    expect(applied).toEqual(["c"])
    expect(extractText(fixed).text).toBe("Fast credit\nfor you")
  })

  it("leaves the original document unchanged", () => {
    const ad = doc(p(t("Guaranteed approval")))
    const before = JSON.stringify(ad)
    applyFixes(ad, [{ id: "a", start: 0, end: 10, text: "Fast" }])
    expect(JSON.stringify(ad)).toBe(before)
  })
})
