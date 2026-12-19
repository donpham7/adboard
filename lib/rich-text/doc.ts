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

/** The document's words, one line per paragraph, heading or list item. */
export function plainText(doc: RichTextNode): string {
  const lines: string[] = []
  let line = ""

  function walk(node: RichTextNode) {
    if (node.type === "text") {
      line += node.text ?? ""
      return
    }
    if (node.type === "hardBreak") {
      line += "\n"
      return
    }
    const isBlock = BLOCKS.has(node.type)
    if (isBlock && line) {
      lines.push(line)
      line = ""
    }
    node.content?.forEach(walk)
    if (isBlock && line) {
      lines.push(line)
      line = ""
    }
  }

  walk(doc)
  if (line) lines.push(line)
  return lines.join("\n")
}

/** True when there are no words in it (only empty paragraphs or spaces). */
export function isEmptyDoc(doc: RichTextNode): boolean {
  return plainText(doc).trim() === ""
}
