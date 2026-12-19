import { describe, expect, it } from "vitest"

import { hasChanges, wordDiff, type DiffPart } from "@/lib/submissions/word-diff"

const read = (parts: DiffPart[], skip: DiffPart["kind"]) =>
  parts.filter((p) => p.kind !== skip).map((p) => p.text).join("")

describe("word diff", () => {
  it("marks a replaced word as removed then added", () => {
    expect(wordDiff("Get guaranteed approval today", "Get fast approval today")).toEqual([
      { kind: "same", text: "Get " },
      { kind: "removed", text: "guaranteed" },
      { kind: "added", text: "fast" },
      { kind: "same", text: " approval today" },
    ])
  })

  it("shows added and removed words on their own", () => {
    const parts = wordDiff("Rates from 5.99% APR", "Rates from 5.99% APR. Terms apply.")
    expect(parts.filter((p) => p.kind === "added").map((p) => p.text.trim())).toEqual([". Terms apply."])
    expect(parts.some((p) => p.kind === "removed")).toBe(false)
  })

  it("reads back as either version", () => {
    const before = "No credit check.\nApply in minutes and get cash today."
    const after = "Checking your rate won't affect your credit.\nApply in minutes."
    const parts = wordDiff(before, after)
    expect(read(parts, "added")).toBe(before)
    expect(read(parts, "removed")).toBe(after)
  })

  it("shows a rewritten phrase as one removed block, then one added block", () => {
    const parts = wordDiff("Card. No annual fee, ever! Apply today.", "Card. Variable APR based on credit. Apply today.")
    expect(parts.filter((p) => p.kind !== "same").map((p) => ({ ...p, text: p.text.trim() }))).toEqual([
      { kind: "removed", text: "No annual fee, ever!" },
      { kind: "added", text: "Variable APR based on credit." },
    ])
  })

  it("doesn't split a change on a stray matching dot", () => {
    const parts = wordDiff("Card. No fee.", "Card, then 19.99% APR.")
    expect(parts.filter((p) => p.kind === "added")).toHaveLength(1)
    expect(read(parts, "added")).toBe("Card. No fee.")
    expect(read(parts, "removed")).toBe("Card, then 19.99% APR.")
  })

  it("finds no changes in the same text", () => {
    const parts = wordDiff("Same words here", "Same words here")
    expect(parts).toEqual([{ kind: "same", text: "Same words here" }])
    expect(hasChanges(parts)).toBe(false)
    expect(hasChanges(wordDiff("a b", "a c"))).toBe(true)
  })

  it("handles empty text", () => {
    expect(wordDiff("", "New copy")).toEqual([{ kind: "added", text: "New copy" }])
    expect(wordDiff("Old copy", "")).toEqual([{ kind: "removed", text: "Old copy" }])
  })
})
