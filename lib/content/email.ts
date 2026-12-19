import PostalMime from "postal-mime"

import { ContentError, htmlToText, normalizeText } from "@/lib/content/text"

// Email submissions: pasted HTML, or an uploaded .eml file. What gets checked is the
// subject line followed by the body.

/** The subject and bodies of a raw email (.eml). */
export async function parseEml(source: string | Uint8Array | ArrayBuffer): Promise<{
  subject: string | null
  html: string | null
  text: string | null
}> {
  try {
    const email = await PostalMime.parse(source)
    return {
      subject: email.subject?.trim() || null,
      html: email.html || null,
      text: email.text || null,
    }
  } catch (e) {
    throw new ContentError("We couldn't open this email file. Save the email again as an .eml file and try again.", {
      cause: e,
    })
  }
}

/**
 * The text to check: the subject line, then the body. The body is the HTML's readable
 * text, or the plain-text version when there's no HTML (or the HTML has no words).
 */
export function emailText(subject: string | null, html: string | null, fallbackText?: string | null): string {
  let body = html ? htmlToText(html) : ""
  if (!body && fallbackText) body = normalizeText(fallbackText)
  const text = normalizeText([subject ?? "", body].join("\n"))
  if (!text) throw new ContentError("We couldn't find any words in this email.")
  return text
}
