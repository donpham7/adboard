import { describe, expect, it } from "vitest"

import { ContentError, htmlDocument, htmlToText, normalizeText, textToDoc } from "@/lib/content/text"
import { emptyDoc, extractText, toDocRange } from "@/lib/rich-text/doc"

describe("normalizeText", () => {
  it("uses \\n line breaks, trims lines and drops blank ones", () => {
    expect(normalizeText("  Borrow up to $40,000  \r\n\r\n\n   Rates from 7.99%\rApply today \n")).toBe(
      "Borrow up to $40,000\nRates from 7.99%\nApply today",
    )
  })

  it("turns tabs and unusual spaces into single spaces", () => {
    expect(normalizeText("Rates\u00A0from\t\t7.99%\u2003APR\u202Fnow\u3000ok")).toBe("Rates from 7.99% APR now ok")
  })

  it("removes invisible characters that split words", () => {
    expect(normalizeText("guaran\u00ADteed\u200B approval\uFEFF")).toBe("guaranteed approval")
    expect(normalizeText("\u200C\u00A0\u200C\u00A0\nHello")).toBe("Hello")
  })

  it("keeps emoji built with zero-width joiners", () => {
    expect(normalizeText("Family 👨\u200D👩\u200D👧 plans")).toBe("Family 👨\u200D👩\u200D👧 plans")
  })

  it("treats unicode line separators as line breaks", () => {
    expect(normalizeText("one\u2028two\u2029three\u000Bfour\fFive")).toBe("one\ntwo\nthree\nfour\nFive")
  })

  it("is empty for whitespace only, and stable when run twice", () => {
    expect(normalizeText(" \n\t \r\n\u00A0")).toBe("")
    const once = normalizeText("  a \t b \n\n c ")
    expect(normalizeText(once)).toBe(once)
  })
})

// A small seeded generator so failures are reproducible.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

const PIECES = [
  "a",
  "B",
  "7.99%",
  "$",
  "APR",
  "guaranteed",
  "é",
  "ß",
  "中文",
  "😀",
  "👨\u200D👩",
  "\u0301",
  " ",
  "  ",
  "\t",
  "\n",
  "\r\n",
  "\r",
  "\u00A0",
  "\u2003",
  "\u3000",
  "\u2028",
  "\u2029",
  "\f",
  "\v",
  "\u200B",
  "\u00AD",
  "\uFEFF",
  "\u200C",
  "\u0000",
  "\u001F",
  "(",
  ")",
  "\\",
  "<p>",
  "&amp;",
]

function randomText(next: () => number): string {
  const n = Math.floor(next() * 40)
  let s = ""
  for (let i = 0; i < n; i++) s += PIECES[Math.floor(next() * PIECES.length)]
  return s
}

describe("textToDoc", () => {
  it("makes one paragraph per line", () => {
    expect(textToDoc("  Borrow now \n\n Rates from 7.99%")).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Borrow now" }] },
        {
          type: "paragraph",
          content: [{ type: "text", text: "Rates from 7.99%" }],
        },
      ],
    })
  })

  it("gives an empty document for empty text", () => {
    expect(textToDoc("")).toEqual(emptyDoc())
    expect(textToDoc(" \n\t ")).toEqual(emptyDoc())
  })

  it("reads back exactly the normalized text, for any input", () => {
    const next = rng(20261219)
    const samples = [
      "",
      " ",
      "\n\n",
      "  leading and trailing  ",
      "\ttabbed\tline\t",
      "line one\r\n\r\n\r\nline two",
      "\u00A0nbsp\u00A0",
      "😀 emoji 👨\u200D👩\u200D👧",
      "a\u2028b",
    ]
    for (let i = 0; i < 3000; i++) samples.push(randomText(next))
    for (const t of samples) {
      expect(extractText(textToDoc(t)).text, JSON.stringify(t)).toBe(normalizeText(t))
    }
  })

  it("maps a plain-text offset to the matching characters in the document", () => {
    const t = "  Borrow up to $40,000 \n\n Everyone's approved, guaranteed!"
    const text = normalizeText(t)
    const { segments } = extractText(textToDoc(t))
    const start = text.indexOf("guaranteed")
    const range = toDocRange(segments, start, start + "guaranteed".length)
    // Paragraph 1 takes positions 0..(1 + 20 + 1); the second paragraph's text starts one after.
    const secondStart = 1 + "Borrow up to $40,000".length + 1 + 1
    expect(range).toEqual({
      from: secondStart + "Everyone's approved, ".length,
      to: secondStart + "Everyone's approved, guaranteed".length,
    })
  })
})

describe("htmlToText", () => {
  it("puts blocks on their own lines and keeps inline text together", () => {
    const html = `<h1>Borrow up to <b>$40,000</b></h1><p>Rates from <em>7.99%</em>
      APR.</p><div>Apply<br>today</div><ul><li>Fast</li><li>Easy</li></ul>`
    expect(htmlToText(html)).toBe("Borrow up to $40,000\nRates from 7.99% APR.\nApply\ntoday\nFast\nEasy")
  })

  it("skips the head, scripts, styles, templates, svg, iframes, images and comments", () => {
    const html = `<!DOCTYPE html><html><head><title>Title</title><meta charset="utf-8"><style>p{color:red}</style>
      <script>document.write("<p>hidden</p>")</script></head><body>
      <!-- a comment --><noscript>Enable JS</noscript><template><p>template</p></template>
      <svg><text>vector</text></svg><iframe src="x">frame</iframe><img src="a.png" alt="logo">
      <p>Visible</p></body></html>`
    expect(htmlToText(html)).toBe("Visible")
  })

  it("decodes entities", () => {
    expect(htmlToText("<p>It&#8217;s fast &amp; easy&nbsp;&mdash; 0&#x25; fees &lt;3</p>")).toBe(
      "It’s fast & easy — 0% fees <3",
    )
  })

  it("separates table cells with spaces and rows with lines", () => {
    expect(
      htmlToText("<table><tr><th>APR</th><th>Term</th></tr><tr><td>7.99%</td><td>36 months</td></tr></table>"),
    ).toBe("APR Term\n7.99% 36 months")
  })

  it("keeps the line breaks inside preformatted text", () => {
    expect(htmlToText("<pre>line one\n  line two</pre><p>after</p>")).toBe("line one\nline two\nafter")
  })

  it("ignores Outlook conditional markup in emails", () => {
    const html = `<!--[if mso]><table><tr><td>Outlook only<![endif]--><![if !mso]><p>Everyone</p><![endif]>`
    expect(htmlToText(html)).toBe("Everyone")
  })

  it("copes with broken markup and very deep nesting", () => {
    expect(htmlToText("<p>Unclosed <b>bold <i>text")).toBe("Unclosed bold text")
    const deep = "<div>".repeat(20_000) + "deep" + "</div>".repeat(20_000)
    expect(htmlToText(deep)).toBe("deep")
  })

  it("is empty when there are no words", () => {
    expect(htmlToText("<html><head><title>x</title></head><body><img src=a.png></body></html>")).toBe("")
  })

  it("returns the page title separately", () => {
    expect(htmlDocument("<title> Personal  loans &amp; more </title><p>Body</p>")).toEqual({
      text: "Body",
      title: "Personal loans & more",
    })
    expect(htmlDocument("<p>No title</p>").title).toBeNull()
  })
})

describe("ContentError", () => {
  it("carries words for the marketer", () => {
    const e = new ContentError("We couldn't reach that page.", {
      detail: "ECONNREFUSED",
    })
    expect(e).toBeInstanceOf(Error)
    expect(e.userMessage).toBe("We couldn't reach that page.")
    expect(e.message).toBe("ECONNREFUSED")
  })
})
