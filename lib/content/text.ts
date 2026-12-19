import { NodeType, parse, type HTMLElement, type Node, type TextNode } from "node-html-parser"

import { emptyDoc, type RichTextDoc } from "@/lib/rich-text/doc"

// Every kind of submission (web page, email, PDF, image) is turned into plain text here,
// then into a rich-text document. The check pipeline reads the text; the review screen
// highlights flags in the document by plain-text offsets, so `extractText(textToDoc(t)).text`
// must equal `normalizeText(t)` exactly.

/** An expected failure, with wording a marketer can act on. */
export class ContentError extends Error {
  readonly userMessage: string

  constructor(userMessage: string, options?: { cause?: unknown; detail?: string }) {
    super(options?.detail ?? userMessage, options?.cause === undefined ? undefined : { cause: options.cause })
    this.name = "ContentError"
    this.userMessage = userMessage
  }
}

// Line breaks other than \n: \r\n, \r, vertical tab, form feed, next line, line and paragraph separators.
const LINE_BREAKS = /\r\n|[\r\v\f\u0085\u2028\u2029]/g
// Characters that take no space and only get in the way of matching words: zero-width space,
// zero-width non-joiner, word joiner, byte-order mark, soft hyphen. (The zero-width joiner
// stays: emoji are built with it.)
const INVISIBLE = /[\u200B\u200C\u2060\uFEFF\u00AD]/g
// Control characters other than tab and newline.
const CONTROL = /[\u0000-\u0008\u000E-\u001F\u007F]/g

/**
 * Plain text in one canonical shape: lines separated by \n, no blank lines, no space at the
 * start or end of a line, single spaces inside a line (tabs and unusual spaces included).
 */
export function normalizeText(raw: string): string {
  return raw
    .replace(LINE_BREAKS, "\n")
    .replace(INVISIBLE, "")
    .replace(CONTROL, "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line !== "")
    .join("\n")
}

/** A rich-text document with one paragraph per line of the normalized text. */
export function textToDoc(text: string): RichTextDoc {
  const normalized = normalizeText(text)
  if (!normalized) return emptyDoc()
  return {
    type: "doc",
    content: normalized.split("\n").map((line) => ({
      type: "paragraph",
      content: [{ type: "text", text: line }],
    })),
  }
}

// Never read: not visible on the page, or not text.
const SKIP = new Set([
  "head",
  "title",
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "math",
  "iframe",
  "object",
  "embed",
  "canvas",
  "img",
  "picture",
  "video",
  "audio",
  "map",
  "textarea",
  "select",
])

// Start a new line before and after.
const BLOCK = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "caption",
  "center",
  "dd",
  "details",
  "dialog",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "hr",
  "html",
  "legend",
  "li",
  "main",
  "menu",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "tfoot",
  "thead",
  "tr",
  "ul",
])

// Separated from their neighbours by a space.
const CELL = new Set(["td", "th"])

const PARSE_OPTIONS = {
  lowerCaseTagName: true,
  comment: false,
  // Raw text: their content isn't parsed as tags.
  blockTextElements: {
    script: true,
    style: true,
    noscript: true,
    textarea: true,
    title: true,
  },
}

// Removed before parsing: comments (including Outlook's <!--[if mso]> … <![endif]-->), and
// markup the parser would otherwise keep as text: <!doctype …>, <?xml …?>, <![if …]>, <![endif]>.
const DECLARATIONS = /<!--[\s\S]*?-->|<!(?!--)[^>]*>|<\?[^>]*>/g

/** The readable text of an HTML page or email, and its <title>. */
export function htmlDocument(html: string): {
  text: string
  title: string | null
} {
  try {
    return walkHtml(parse(html.replace(DECLARATIONS, ""), PARSE_OPTIONS))
  } catch (e) {
    throw new ContentError("We couldn't read the words on that page.", {
      cause: e,
    })
  }
}

function walkHtml(root: HTMLElement): { text: string; title: string | null } {
  let title: string | null = null
  const out: string[] = []
  // Walked with an explicit stack so deeply nested markup can't overflow the call stack.
  // A `close` entry ends the block or cell whose children were pushed after it.
  type Item = { node: Node; pre: boolean } | { close: "block" | "cell" }
  const stack: Item[] = [{ node: root, pre: false }]
  while (stack.length) {
    const item = stack.pop()!
    if ("close" in item) {
      out.push(item.close === "block" ? "\n" : " ")
      continue
    }
    const { node, pre } = item
    if (node.nodeType === NodeType.TEXT_NODE) {
      const value = (node as TextNode).text
      out.push(pre ? value.replace(/\r\n?/g, "\n") : value.replace(/[\t\n\f\r ]+/g, " "))
      continue
    }
    if (node.nodeType !== NodeType.ELEMENT_NODE) continue
    const tag = (node as HTMLElement).rawTagName?.toLowerCase() ?? ""
    // The page title, usually inside <head> (which is otherwise skipped).
    if (title === null && (tag === "title" || tag === "head")) {
      const el =
        tag === "title" ? node : node.childNodes.find((c) => (c as HTMLElement).rawTagName?.toLowerCase() === "title")
      if (el) title = normalizeText(el.text).replace(/\n/g, " ") || null
    }
    if (SKIP.has(tag)) continue
    if (tag === "br") {
      out.push("\n")
      continue
    }
    const inPre = pre || tag === "pre" || tag === "listing" || tag === "plaintext"
    if (BLOCK.has(tag)) {
      out.push("\n")
      stack.push({ close: "block" })
    } else if (CELL.has(tag)) {
      out.push(" ")
      stack.push({ close: "cell" })
    }
    for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push({ node: node.childNodes[i], pre: inPre })
  }

  return { text: normalizeText(out.join("")), title }
}

/** The readable text of an HTML page or email, in `normalizeText` form. */
export function htmlToText(html: string): string {
  return htmlDocument(html).text
}
