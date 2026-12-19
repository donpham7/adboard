import { describe, expect, it } from "vitest"

import {
  MAX_DOC_BYTES,
  emptyDoc,
  extractText,
  isEmptyDoc,
  isRichTextDoc,
  plainText,
  toDocRange,
  toTextRange,
  type RichTextDoc,
} from "@/lib/rich-text/doc"

const p = (...text: string[]) => ({
  type: "paragraph",
  content: text.map((t) => ({ type: "text", text: t })),
})

const ad: RichTextDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Spring rates" }] },
    p("Rates from ", "5.99% APR"),
    {
      type: "bulletList",
      content: [
        { type: "listItem", content: [p("No fees")] },
        { type: "listItem", content: [p("Same-day decision")] },
      ],
    },
    { type: "paragraph", content: [{ type: "text", text: "Line one" }, { type: "hardBreak" }, { type: "text", text: "line two" }] },
  ],
}

describe("plain text of a draft", () => {
  it("puts each heading, paragraph and list item on its own line", () => {
    expect(plainText(ad)).toBe(
      "Spring rates\nRates from 5.99% APR\nNo fees\nSame-day decision\nLine one\nline two",
    )
  })

  it("is empty for a new draft", () => {
    expect(plainText(emptyDoc())).toBe("")
  })
})

describe("empty drafts", () => {
  it("treats a new draft and one with only spaces as empty", () => {
    expect(isEmptyDoc(emptyDoc())).toBe(true)
    expect(isEmptyDoc({ type: "doc", content: [p("   "), { type: "paragraph" }] })).toBe(true)
  })

  it("treats any words as content", () => {
    expect(isEmptyDoc({ type: "doc", content: [p("Apply today")] })).toBe(false)
  })
})

describe("what can be saved", () => {
  it("accepts an editor document", () => {
    expect(isRichTextDoc(ad)).toBe(true)
    expect(isRichTextDoc(emptyDoc())).toBe(true)
  })

  it("refuses anything that isn't a document", () => {
    expect(isRichTextDoc(null)).toBe(false)
    expect(isRichTextDoc("Apply today")).toBe(false)
    expect(isRichTextDoc({ type: "paragraph" })).toBe(false)
    expect(isRichTextDoc({ type: "doc", content: "text" })).toBe(false)
  })

  it("refuses a document over the size limit", () => {
    const huge = { type: "doc", content: [p("x".repeat(MAX_DOC_BYTES))] }
    expect(isRichTextDoc(huge)).toBe(false)
  })
})

describe("finding flagged words in the editor", () => {
  it("maps text offsets to editor positions across paragraphs and lists", () => {
    const { text, segments } = extractText(ad)
    const at = (word: string) => {
      const start = text.indexOf(word)
      return toDocRange(segments, start, start + word.length)
    }
    // doc > heading(1) "Spring rates" starts at position 1
    expect(at("Spring")).toEqual({ from: 1, to: 7 })
    // heading is 14 positions (12 chars + 2); the paragraph opens at 14, text at 15
    expect(at("5.99% APR")).toEqual({ from: 26, to: 35 })
    expect(at("No fees")).not.toBeNull()
  })

  it("gives nothing for offsets outside the text", () => {
    const { segments } = extractText(ad)
    expect(toDocRange(segments, 500, 510)).toBeNull()
    expect(toDocRange(segments, 3, 3)).toBeNull()
  })
})

describe("toTextRange", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Rates from 7.99%." }] },
      { type: "paragraph", content: [{ type: "text", text: "Apply today." }] },
    ],
  }
  const { text, segments } = extractText(doc)

  it("turns a selection back into the same words in the text", () => {
    const range = toDocRange(segments, text.indexOf("7.99%"), text.indexOf("7.99%") + 5)!
    const back = toTextRange(segments, range.from, range.to)!
    expect(text.slice(back.start, back.end)).toBe("7.99%")
  })

  it("covers a selection that runs across paragraphs", () => {
    const from = toDocRange(segments, text.indexOf("7.99%"), text.indexOf("7.99%") + 1)!.from
    const to = toDocRange(segments, text.indexOf("Apply"), text.indexOf("Apply") + 5)!.to
    const back = toTextRange(segments, from, to)!
    expect(text.slice(back.start, back.end)).toBe("7.99%.\nApply")
  })

  it("returns nothing for an empty selection", () => {
    expect(toTextRange(segments, 3, 3)).toBeNull()
  })
})
