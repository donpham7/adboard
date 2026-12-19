import type { RichTextDoc, RichTextNode } from "./doc"

/**
 * Puts suggested wording into a rich-text document, for an ad that's sent back: each fix
 * replaces the flagged words (plain-text offsets from `extractText`), or is added as a new
 * paragraph at the end when something was missing. Works on the stored JSON, so the server
 * can prepare the writer's draft without an editor.
 */
export type Fix = { id: string; start: number; end: number; text: string } | { id: string; append: string }

/** Inline nodes that take one editor position and have no content (as in `extractText`). */
const INLINE_LEAVES = new Set(["hardBreak", "image"])
const BLOCKS = new Set(["paragraph", "heading", "listItem", "blockquote"])

/** Every text node with where it starts in the plain text, walked the same way as `extractText`. */
function textRuns(doc: RichTextNode): { node: RichTextNode; t: number; n: number }[] {
  const runs: { node: RichTextNode; t: number; n: number }[] = []
  let length = 0
  let pendingBreak = false

  function emit(n: number) {
    if (pendingBreak) {
      length += 1
      pendingBreak = false
    }
    length += n
  }

  function walk(node: RichTextNode) {
    if (node.type === "text") {
      const n = (node.text ?? "").length
      if (n) {
        if (pendingBreak) {
          length += 1
          pendingBreak = false
        }
        runs.push({ node, t: length, n })
        length += n
      }
      return
    }
    if (INLINE_LEAVES.has(node.type)) {
      if (node.type === "hardBreak") emit(1)
      return
    }
    const isBlock = BLOCKS.has(node.type)
    if (isBlock && length) pendingBreak = true
    for (const child of node.content ?? []) walk(child)
    if (isBlock && length) pendingBreak = true
  }

  walk(doc)
  return runs
}

/** Drops text nodes left empty, which an editor document can't hold. */
function dropEmptyText(node: RichTextNode) {
  if (!node.content) return
  node.content = node.content.filter((child) => child.type !== "text" || Boolean(child.text))
  node.content.forEach(dropEmptyText)
}

/**
 * The document with the fixes in it, and which fixes went in. A fix is skipped when its
 * words cross from one paragraph to the next, or overlap a fix already placed.
 */
export function applyFixes(doc: RichTextDoc, fixes: Fix[]): { doc: RichTextDoc; applied: string[] } {
  const next = structuredClone(doc)
  const runs = textRuns(next)
  const applied: string[] = []

  // Last first, so the offsets of earlier words don't move.
  const replacements = fixes
    .filter((f): f is Extract<Fix, { start: number }> => "start" in f && f.end > f.start && f.text.length > 0)
    .sort((a, b) => b.start - a.start)
  let limit = Infinity
  for (const fix of replacements) {
    if (fix.end > limit) continue
    const touched = runs.filter((r) => r.t < fix.end && r.t + r.n > fix.start)
    if (touched.length === 0) continue
    // Text runs in one paragraph sit end to end; a gap means a line break between them.
    const covered = touched.every((r, i) => i === 0 || r.t === touched[i - 1].t + touched[i - 1].n)
    if (!covered || touched[0].t > fix.start || touched.at(-1)!.t + touched.at(-1)!.n < fix.end) continue

    touched.forEach((r, i) => {
      const current = r.node.text ?? ""
      const before = current.slice(0, Math.max(fix.start - r.t, 0))
      const after = fix.end - r.t < r.n ? current.slice(fix.end - r.t) : ""
      r.node.text = before + (i === 0 ? fix.text : "") + after
    })
    limit = fix.start
    applied.push(fix.id)
  }

  for (const fix of fixes) {
    if (!("append" in fix) || !fix.append.trim()) continue
    next.content = [...(next.content ?? []), { type: "paragraph", content: [{ type: "text", text: fix.append }] }]
    applied.push(fix.id)
  }

  dropEmptyText(next)
  return { doc: next, applied }
}
