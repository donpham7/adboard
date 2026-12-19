import { describe, expect, it } from "vitest"

import { NOTE_MAX, TITLE_MAX } from "@/lib/submissions/labels"
import { isUuid, parseNewSubmission, parseNote } from "@/lib/submissions/validate"

const WORKSPACE = "6f1c2a9e-3b4d-4c8a-9e2f-1a2b3c4d5e6f"
const valid = {
  workspaceId: WORKSPACE,
  title: "  Spring   personal loan email ",
  product: "personal_loan",
  channel: "email",
}

describe("new submission form", () => {
  it("accepts a complete form and tidies the title's spaces", () => {
    expect(parseNewSubmission(valid)).toEqual({
      ok: true,
      value: {
        workspaceId: WORKSPACE,
        title: "Spring personal loan email",
        product: "personal_loan",
        channel: "email",
      },
    })
  })

  it("says what's missing for each empty field", () => {
    const result = parseNewSubmission({ workspaceId: "", title: " ", product: "", channel: null })
    expect(result).toEqual({
      ok: false,
      errors: {
        title: "Give it a name reviewers will recognize.",
        product: "Choose the product it promotes.",
        channel: "Choose where it will run.",
        workspaceId: "Choose a workspace.",
      },
    })
  })

  it("refuses a title that's too long", () => {
    const result = parseNewSubmission({ ...valid, title: "a".repeat(TITLE_MAX + 1) })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.title).toMatch(/under 120/)
  })

  it("refuses products and channels that don't exist", () => {
    const result = parseNewSubmission({ ...valid, product: "car_loan", channel: "billboard" })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(Object.keys(result.errors)).toEqual(["product", "channel"])
  })
})

describe("note sent with a submission", () => {
  it("trims the note and treats blank as no note", () => {
    expect(parseNote("  Goes live Monday ")).toEqual({ ok: true, note: "Goes live Monday" })
    expect(parseNote("   ")).toEqual({ ok: true, note: null })
    expect(parseNote(undefined)).toEqual({ ok: true, note: null })
  })

  it("refuses a note that's too long", () => {
    expect(parseNote("a".repeat(NOTE_MAX + 1)).ok).toBe(false)
  })
})

describe("ids in links", () => {
  it("only accepts real ids", () => {
    expect(isUuid(WORKSPACE)).toBe(true)
    expect(isUuid("new")).toBe(false)
    expect(isUuid(`${WORKSPACE}' or 1=1`)).toBe(false)
  })
})
