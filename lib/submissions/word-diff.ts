import { diffWordsWithSpace } from "diff"

export type DiffPart = { kind: "same" | "added" | "removed"; text: string }

/**
 * What changed between two versions' text, word by word, in reading order. Spaces and line
 * breaks count as words so the result reads back as either text: drop the added parts to get
 * `before`, drop the removed parts to get `after`.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const parts: DiffPart[] = diffWordsWithSpace(before, after).map((change) => ({
    kind: change.added ? "added" : change.removed ? "removed" : "same",
    text: change.value,
  }))
  return group(parts)
}

/**
 * A rewritten phrase reads as one removed block, then one added block, instead of words
 * alternating ("~~No~~variable ~~annual~~APR"). Changes joined only by spaces or punctuation are grouped.
 */
function group(parts: DiffPart[]): DiffPart[] {
  const out: DiffPart[] = []
  let i = 0
  while (i < parts.length) {
    if (parts[i].kind === "same") {
      out.push(parts[i++])
      continue
    }
    let removed = ""
    let added = ""
    while (i < parts.length) {
      const p = parts[i]
      if (p.kind === "removed") removed += p.text
      else if (p.kind === "added") added += p.text
      else if (/^[\s\p{P}]+$/u.test(p.text) && parts[i + 1] && parts[i + 1].kind !== "same") {
        removed += p.text
        added += p.text
      } else break
      i++
    }
    if (removed) out.push({ kind: "removed", text: removed })
    if (added) out.push({ kind: "added", text: added })
  }
  return out
}

/** Whether a diff has any change at all. */
export function hasChanges(parts: DiffPart[]) {
  return parts.some((p) => p.kind !== "same")
}
