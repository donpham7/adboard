/**
 * Rich-text documents are stored as Tiptap (ProseMirror) JSON. These helpers
 * work on that JSON without an editor, so the server can check what it saves.
 */

export type RichTextNode = {
  type: string
  text?: string
  content?: RichTextNode[]
  marks?: { type: string; attrs?: Record<string, unknown> }[]
  attrs?: Record<string, unknown>
}

export type RichTextDoc = RichTextNode & { type: "doc" }

/** Drafts larger than this are refused (roughly 100 pages of text). */
export const MAX_DOC_BYTES = 500_000

const BLOCKS = new Set(["paragraph", "heading", "listItem", "blockquote"])

export function emptyDoc(): RichTextDoc {
  return { type: "doc", content: [{ type: "paragraph" }] }
}

/** True when the value has the shape of a document and isn't too large. */
export function isRichTextDoc(value: unknown): value is RichTextDoc {
  if (!value || typeof value !== "object") return false
  if ((value as { type?: unknown }).type !== "doc") return false
  const content = (value as { content?: unknown }).content
  if (content !== undefined && !Array.isArray(content)) return false
  return JSON.stringify(value).length <= MAX_DOC_BYTES
}

/**
 * Where a run of the plain text sits in the editor document: plain-text offset `t`,
 * editor position `p`, length `n`. Lets a flag found in the text be highlighted in the editor.
 */
export type TextSegment = { t: number; p: number; n: number }

/** Inline nodes that take one editor position and have no content. */
const INLINE_LEAVES = new Set(["hardBreak", "image"])

/**
 * The document's words, one line per paragraph, heading or list item, plus where each
 * run of text sits in the editor (ProseMirror positions: every non-text node takes one
 * position to open and one to close; the document itself takes none).
 */
export function extractText(doc: RichTextNode): { text: string; segments: TextSegment[] } {
  let text = ""
  let pendingBreak = false
  const segments: TextSegment[] = []

  function emit(value: string, pos: number | null) {
    if (pendingBreak) {
      text += "\n"
      pendingBreak = false
    }
    if (pos !== null) segments.push({ t: text.length, p: pos, n: value.length })
    text += value
  }

  // Returns the node's size in editor positions.
  function walk(node: RichTextNode, pos: number): number {
    if (node.type === "text") {
      const value = node.text ?? ""
      if (value) emit(value, pos)
      return value.length
    }
    if (INLINE_LEAVES.has(node.type)) {
      if (node.type === "hardBreak") emit("\n", null)
      return 1
    }
    const isDoc = node.type === "doc"
    const isBlock = BLOCKS.has(node.type)
    if (isBlock && text) pendingBreak = true
    let inner = isDoc ? pos : pos + 1
    for (const child of node.content ?? []) inner += walk(child, inner)
    if (isBlock && text) pendingBreak = true
    return isDoc ? inner - pos : inner - pos + 1
  }

  walk(doc, 0)
  return { text, segments }
}

/** The document's words, one line per paragraph, heading or list item. */
export function plainText(doc: RichTextNode): string {
  return extractText(doc).text
}

/** True when there are no words in it (only empty paragraphs or spaces). */
export function isEmptyDoc(doc: RichTextNode): boolean {
  return plainText(doc).trim() === ""
}

/**
 * Editor positions for plain-text offsets [start, end), using the segments from
 * `extractText`. Null when the offsets fall outside the text.
 */
export function toDocRange(
  segments: TextSegment[],
  start: number,
  end: number,
): { from: number; to: number } | null {
  if (end <= start) return null
  const at = (offset: number) => segments.find((s) => offset >= s.t && offset < s.t + s.n)
  const first = at(start)
  const last = at(end - 1)
  if (!first || !last) return null
  return { from: first.p + (start - first.t), to: last.p + (end - 1 - last.t) + 1 }
}

/**
 * Plain-text offsets [start, end) for an editor selection, the reverse of `toDocRange`.
 * A selection edge between blocks snaps to the nearest text inside the selection. Null
 * when the selection holds no text.
 */
export function toTextRange(
  segments: TextSegment[],
  from: number,
  to: number,
): { start: number; end: number } | null {
  if (to <= from) return null
  let start: number | null = null
  let end: number | null = null
  for (const s of segments) {
    const lo = Math.max(from, s.p)
    const hi = Math.min(to, s.p + s.n)
    if (hi <= lo) continue
    start ??= s.t + (lo - s.p)
    end = s.t + (hi - s.p)
  }
  return start === null || end === null ? null : { start, end }
}
