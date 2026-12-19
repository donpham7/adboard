import { describe, expect, it } from "vitest"

import {
  MAX_DOC_BYTES,
  emptyDoc,
  isEmptyDoc,
  isRichTextDoc,
  plainText,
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
