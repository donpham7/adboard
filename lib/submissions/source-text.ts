import "server-only"

import { emailText } from "@/lib/content/email"
import { fetchPageText } from "@/lib/content/fetch-page"
import { imageText } from "@/lib/content/image"
import { pdfText } from "@/lib/content/pdf"
import { ContentError } from "@/lib/content/text"

import type { ContentType } from "./labels"

/** A draft's or version's content, for every type but written copy. */
export type Source = {
  content_type: ContentType
  source_url: string | null
  email_subject: string | null
  email_html: string | null
  file_path: string | null
  file_mime: string | null
}

export type SourceText = { ok: true; text: string } | { ok: false; error: string }

/**
 * The words in a web page, email, PDF or image: what the rules and Claude check. Expected
 * problems (page unreachable, unreadable PDF, no words in the image) come back as plain words.
 */
export async function sourceText(
  source: Source,
  download: (path: string) => Promise<Uint8Array | null>,
): Promise<SourceText> {
  try {
    switch (source.content_type) {
      case "url": {
        if (!source.source_url) return { ok: false, error: "Add the page’s web address first." }
        const page = await fetchPageText(source.source_url)
        return { ok: true, text: page.text }
      }
      case "email": {
        if (!source.email_html?.trim()) return { ok: false, error: "Add the email first." }
        return { ok: true, text: emailText(source.email_subject, source.email_html) }
      }
      case "pdf":
      case "image": {
        if (!source.file_path) return { ok: false, error: `Upload the ${source.content_type === "pdf" ? "PDF" : "image"} first.` }
        const bytes = await download(source.file_path)
        if (!bytes) return { ok: false, error: "We couldn’t open the file. Upload it again." }
        if (source.content_type === "pdf") return { ok: true, text: (await pdfText(bytes)).text }
        return { ok: true, text: await imageText(bytes, source.file_mime ?? "") }
      }
      default:
        return { ok: false, error: "This kind of submission has no file or page to read." }
    }
  } catch (error) {
    if (error instanceof ContentError) return { ok: false, error: error.userMessage }
    console.error("couldn't read the submission's content", source.content_type, error)
    return { ok: false, error: "We couldn’t read it just now. Try again." }
  }
}
