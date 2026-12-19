/** Limits on what reviewers and submitters type during review. */
export const COMMENT_MAX = 4000
export const REASON_MAX = 1000

type Parsed = { ok: true; text: string } | { ok: false; error: string }

/** A reply on a flag: required, trimmed, not too long. */
export function parseComment(value: unknown): Parsed {
  const text = typeof value === "string" ? value.trim() : ""
  if (!text) return { ok: false, error: "Write a reply first." }
  if (text.length > COMMENT_MAX) return { ok: false, error: `Keep replies under ${COMMENT_MAX.toLocaleString()} characters.` }
  return { ok: true, text }
}

/**
 * Why a flag was dismissed or a submission rejected. The submitter sees it, so it's
 * required.
 */
export function parseReason(value: unknown, what: "dismiss" | "reject"): Parsed {
  const text = typeof value === "string" ? value.trim() : ""
  if (!text) {
    return {
      ok: false,
      error: what === "dismiss" ? "Say why this flag doesn’t apply." : "Say why it’s rejected.",
    }
  }
  if (text.length > REASON_MAX) return { ok: false, error: `Keep it under ${REASON_MAX.toLocaleString()} characters.` }
  return { ok: true, text }
}
