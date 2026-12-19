import "server-only"

import { extractText, getDocumentProxy } from "unpdf"

import { ContentError, normalizeText } from "@/lib/content/text"
import { callTranscribe, transcribe, type Transcribe } from "@/lib/content/transcribe"

// PDF submissions. Most PDFs carry their words as text, which we read directly. A scanned
// PDF is only pictures of pages; then Claude reads the pages instead (via "ai").

export const MAX_PDF_BYTES = 25 * 1024 * 1024
export const MAX_PDF_PAGES = 100

const UNREADABLE =
  "We couldn't read this PDF. It may be damaged or password-protected. Save it again without a password and try again."

/** True when there's at least one letter or digit, i.e. real selectable text, not just stray marks. */
const hasWords = (text: string) => /[\p{L}\p{N}]/u.test(text)

/** The PDF's text, one line per line of text, pages in order. */
export async function pdfText(
  bytes: Uint8Array,
  call: Transcribe = callTranscribe,
): Promise<{ text: string; pages: number; via: "text" | "ai" }> {
  if (bytes.byteLength === 0) throw new ContentError("This PDF file is empty. Choose the file again.")
  if (bytes.byteLength > MAX_PDF_BYTES) throw new ContentError("PDFs can be up to 25 MB.")

  let pages: number
  let text: string
  try {
    // PDF.js may take over the buffer it's given, so it gets a copy; `bytes` stays usable for Claude.
    const pdf = await getDocumentProxy(new Uint8Array(bytes))
    try {
      pages = pdf.numPages
      if (pages > MAX_PDF_PAGES)
        throw new ContentError(`PDFs can be up to ${MAX_PDF_PAGES} pages. This one has ${pages}.`)
      const result = await extractText(pdf, { mergePages: false })
      text = normalizeText(result.text.join("\n"))
    } finally {
      // `loadingTask` is missing from unpdf's types; it's how unpdf itself releases a document.
      await (pdf as unknown as { loadingTask: { destroy(): Promise<void> } }).loadingTask.destroy().catch(() => {})
    }
  } catch (e) {
    if (e instanceof ContentError) throw e
    throw new ContentError(UNREADABLE, { cause: e })
  }

  if (hasWords(text)) return { text, pages, via: "text" }

  const read = await transcribe({ kind: "pdf", data: bytes }, call)
  if (!hasWords(read)) throw new ContentError("We couldn't find any words in this PDF.")
  return { text: read, pages, via: "ai" }
}
