// @vitest-environment jsdom
import { Editor } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { afterEach, describe, expect, it } from "vitest"

import { FlagHighlights, flagHighlightsKey, type Highlight } from "@/components/editor/flag-highlights"

let editor: Editor | null = null
afterEach(() => editor?.destroy())

function setUp(text: string) {
  const element = document.createElement("div")
  document.body.append(element)
  editor = new Editor({ element, extensions: [StarterKit, FlagHighlights], content: `<p>${text}</p>` })
  return editor
}

function show(e: Editor, highlights: Highlight[]) {
  e.view.dispatch(e.state.tr.setMeta(flagHighlightsKey, { highlights }))
}

const markers = (e: Editor) => [...e.view.dom.querySelectorAll(".flag-marker")].map((m) => m.textContent)

describe("flag highlights", () => {
  // "Apply today and get your money tomorrow" — positions start at 1 inside the paragraph.
  const today = { id: "a", from: 7, to: 12, severity: "medium" } as const
  const money = { id: "b", from: 17, to: 40, severity: "medium" } as const

  it("numbers each highlight", () => {
    const e = setUp("Apply today and get your money tomorrow")
    show(e, [{ ...money, number: 1 }])
    expect(markers(e)).toEqual(["1"])
  })

  it("renumbers the highlights after one that's added earlier in the text", () => {
    const e = setUp("Apply today and get your money tomorrow")
    show(e, [{ ...money, number: 1 }])
    show(e, [
      { ...today, number: 1 },
      { ...money, number: 2 },
    ])
    expect(markers(e)).toEqual(["1", "2"])
  })

  it("renumbers a highlight in a paragraph whose words didn't change", () => {
    // "Consolidate your debt." then "Get your money tomorrow." — the second paragraph starts at 25.
    const e = setUp("Consolidate your debt.</p><p>Get your money tomorrow.")
    const consolidate = { id: "c", from: 1, to: 12, severity: "medium" } as const
    const later = { id: "d", from: 26, to: 49, severity: "medium" } as const
    show(e, [{ ...later, number: 1 }])
    show(e, [
      { ...consolidate, number: 1 },
      { ...later, number: 2 },
    ])
    expect(markers(e)).toEqual(["1", "2"])
  })
})
