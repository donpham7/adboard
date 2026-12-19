// Finding quoted words in a text, forgiving small differences (case, spacing, curly quotes).
// Used by the check (Claude's quotes) and the draft editor (sent-back flags in edited copy).

const FOLD: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u00a0": " ",
}

/** Lowercased, with curly quotes and dashes folded and runs of spaces squeezed; `at` maps back. */
function fold(s: string): { text: string; at: number[] } {
  let text = ""
  const at: number[] = []
  for (let i = 0; i < s.length; i++) {
    const c = FOLD[s[i]] ?? s[i].toLowerCase()
    if (/\s/.test(c)) {
      if (text.endsWith(" ") || text === "") continue
      text += " "
    } else {
      text += c
    }
    at.push(i)
  }
  return { text, at }
}

/**
 * Finds Claude's quote in the ad: exactly, then ignoring case, spacing, curly quotes and
 * surrounding punctuation or "…". Returns where it is in the original text, or null.
 */
export function locateQuote(text: string, quote: string): { start: number; end: number } | null {
  const q = quote.trim()
  if (!q) return null
  const exact = text.indexOf(q)
  if (exact >= 0) return { start: exact, end: exact + q.length }

  const t = fold(text)
  const folded = fold(q)
    .text.trim()
    .replace(/^(\.\.\.|…|["'])+|(\.\.\.|…|["'])+$/g, "")
    .trim()
  if (!folded) return null
  const i = t.text.indexOf(folded)
  if (i < 0) return null
  return { start: t.at[i], end: t.at[i + folded.length - 1] + 1 }
}
