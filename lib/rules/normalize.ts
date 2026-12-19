/**
 * Text cleanup before matching (ARCHITECTURE.md §4, Stage 1): lower case, straight quotes,
 * dashes and hyphens read as spaces, and runs of whitespace collapsed to one space.
 * `map[i]` is the original offset of cleaned character i, so a match in the cleaned text
 * can be traced back to the exact words in the ad.
 */
export type Normalized = { text: string; map: number[] }

const QUOTES: Record<string, string> = { "\u2018": "'", "\u2019": "'", "\u201C": '"', "\u201D": '"' }
const DASHES = new Set(["-", "\u2010", "\u2011", "\u2012", "\u2013", "\u2014", "\u2212"])

export function normalize(input: string): Normalized {
  let text = ""
  const map: number[] = []

  for (let i = 0; i < input.length; i++) {
    let c = input[i]
    if (DASHES.has(c) || /\s/.test(c)) c = " "
    else c = QUOTES[c] ?? c.toLowerCase()[0] ?? c

    if (c === " ") {
      if (text === "" || text.endsWith(" ")) continue
    }
    text += c
    map.push(i)
  }
  if (text.endsWith(" ")) {
    text = text.slice(0, -1)
    map.pop()
  }
  return { text, map }
}

/** Cleans a rule's phrase the same way as the ad, so "Pre-approved" matches "pre approved". */
export function normalizePhrase(phrase: string): string {
  return normalize(phrase).text
}

/** Original [start, end) for a cleaned [start, end). */
export function toOriginal(n: Normalized, start: number, end: number): { start: number; end: number } {
  return { start: n.map[start], end: n.map[end - 1] + 1 }
}

const WORD_CHAR = /[a-z0-9]/

/** Every place a cleaned phrase appears as whole words. */
export function findPhrase(text: string, phrase: string): { start: number; end: number }[] {
  const found: { start: number; end: number }[] = []
  if (!phrase) return found
  let from = 0
  for (;;) {
    const at = text.indexOf(phrase, from)
    if (at === -1) break
    const before = at === 0 ? "" : text[at - 1]
    const after = text[at + phrase.length] ?? ""
    const startsWord = !WORD_CHAR.test(phrase[0]) || !WORD_CHAR.test(before)
    const endsWord = !WORD_CHAR.test(phrase[phrase.length - 1]) || !WORD_CHAR.test(after)
    if (startsWord && endsWord) found.push({ start: at, end: at + phrase.length })
    from = at + 1
  }
  return found
}

/** For each cleaned character, which word it's in (0-based). Used for "within N words". */
export function wordIndexes(text: string): number[] {
  const index: number[] = new Array(text.length)
  let word = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== " " && (i === 0 || text[i - 1] === " ")) word++
    index[i] = Math.max(word, 0)
  }
  return index
}
