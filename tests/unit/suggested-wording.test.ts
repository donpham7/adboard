import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { Unrecoverable, wordingWithClaude, type AskWording } from "@/lib/ai/claude"
import { buildWordingPrompt, cleanWording, WORDING_MAX, type WordingInput } from "@/lib/ai/wording"
import { placeInText } from "@/lib/checks/flag-view"

const text = "Guaranteed approval on loans up to $40,000. Apply today."

function input(over: Partial<WordingInput> = {}): WordingInput {
  return {
    text,
    quote: "Guaranteed approval",
    rule: {
      title: "Promises guaranteed approval",
      description: "Ads can't promise approval.",
      regulation: "UDAAP",
      citation: "12 U.S.C. 5531",
    },
    explanation: "Approval depends on credit, so it can't be promised.",
    current: null,
    scope: { product: "personal_loan", channel: "display_ad" },
    terms: { apr_ranges: [{ min: 7.99, max: 35.99 }] } as never,
    ...over,
  }
}

describe("buildWordingPrompt", () => {
  it("asks for wording that replaces the flagged words, with the ad, the problem and the terms", () => {
    const { system, user } = buildWordingPrompt(input())
    expect(system).toMatch(/never invent rates/i)
    expect(user).toContain(text)
    expect(user).toContain("<flagged_words>Guaranteed approval</flagged_words>")
    expect(user).toContain("Promises guaranteed approval (UDAAP 12 U.S.C. 5531)")
    expect(user).toContain("Approval depends on credit")
    expect(user).toContain("7.99")
    expect(user).not.toContain("<current>")
  })

  it("asks for wording to add when something is missing", () => {
    const { user } = buildWordingPrompt(input({ quote: null }))
    expect(user).not.toContain("<flagged_words>")
    expect(user).toMatch(/wording to add to the end of the ad/)
  })

  it("includes the current suggestion when there is one", () => {
    const { user } = buildWordingPrompt(input({ current: "Fast decisions", terms: null }))
    expect(user).toContain("<current>Fast decisions</current>")
    expect(user).toContain("None on file.")
  })
})

describe("cleanWording", () => {
  it("trims and takes off quotes around the wording", () => {
    expect(cleanWording('  "Fast decisions"  ')).toBe("Fast decisions")
    expect(cleanWording("“Fast decisions”")).toBe("Fast decisions")
  })

  it("keeps quotes that are part of the wording", () => {
    expect(cleanWording('Rated "great" by customers')).toBe('Rated "great" by customers')
  })

  it("returns null for nothing", () => {
    expect(cleanWording("  ")).toBeNull()
    expect(cleanWording('""')).toBeNull()
  })

  it("cuts very long wording to fit", () => {
    expect(cleanWording("a".repeat(WORDING_MAX + 50))).toHaveLength(WORDING_MAX)
  })
})

describe("wordingWithClaude", () => {
  it("returns Claude's cleaned wording", async () => {
    const ask: AskWording = vi.fn().mockResolvedValue({ wording: ' "Fast decisions" ' })
    expect(await wordingWithClaude(input(), ask)).toEqual({ ok: true, wording: "Fast decisions" })
  })

  it("tries once more after a failure", async () => {
    const ask: AskWording = vi
      .fn()
      .mockRejectedValueOnce(new Error("overloaded"))
      .mockResolvedValue({ wording: "Fast decisions" })
    expect(await wordingWithClaude(input(), ask)).toEqual({ ok: true, wording: "Fast decisions" })
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it("doesn't retry a refusal", async () => {
    const ask: AskWording = vi.fn().mockRejectedValue(new Unrecoverable("declined"))
    expect(await wordingWithClaude(input(), ask)).toEqual({ ok: false, error: "declined" })
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it("reports empty wording as a failure", async () => {
    const ask: AskWording = vi.fn().mockResolvedValue({ wording: "" })
    expect(await wordingWithClaude(input(), ask)).toMatchObject({ ok: false })
  })
})

describe("placeInText", () => {
  const flag = { id: "f1", quote: "Guaranteed approval", start: 0, end: 19 }

  it("keeps the place when the words are still there", () => {
    expect(placeInText([flag], text)[0]).toEqual(flag)
  })

  it("finds the words where they moved to", () => {
    const edited = `New! ${text}`
    expect(placeInText([flag], edited)[0]).toMatchObject({ start: 5, end: 24 })
  })

  it("forgets the place once the words are gone", () => {
    expect(placeInText([flag], "Fast decisions on loans.")[0]).toMatchObject({ start: null, end: null })
  })

  it("leaves flags about something missing alone", () => {
    const missing = { id: "f2", quote: null, start: null, end: null }
    expect(placeInText([missing], text)[0]).toBe(missing)
  })
})
