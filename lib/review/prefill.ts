import "server-only"

import { locateQuote } from "@/lib/checks/locate-quote"
import { applyFixes, type Fix } from "@/lib/rich-text/apply-fixes"
import { extractText, isRichTextDoc } from "@/lib/rich-text/doc"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Json } from "@/lib/supabase/database.types"

/**
 * When changes are requested on written copy, the writer's draft comes back with each
 * confirmed flag's suggested wording already in it, so they check it rather than type it.
 * The database has just refilled the draft from the version; this puts the wording in.
 * Returns how many fixes went in (0 for web pages, emails, PDFs and images, which are
 * fixed in the original). Never throws: if it fails, the writer still has the flags.
 */
export async function prefillSentBackDraft(submissionId: string, versionId: string): Promise<number> {
  try {
    const admin = createAdminClient()
    const [{ data: version }, { data: flags }] = await Promise.all([
      admin.from("submission_versions").select("rich_text").eq("id", versionId).maybeSingle(),
      admin
        .from("flags")
        .select("id, suggested_fix, occurrences:flag_occurrences!inner(quoted_text, location, version_id)")
        .eq("submission_id", submissionId)
        .eq("status", "confirmed")
        .eq("occurrences.version_id", versionId),
    ])
    if (!version || !isRichTextDoc(version.rich_text)) return 0

    const { text } = extractText(version.rich_text)
    const fixes: Fix[] = []
    for (const flag of flags ?? []) {
      const wording = flag.suggested_fix?.trim()
      const here = flag.occurrences[0]
      if (!wording || !here) continue
      const quote = here.quoted_text?.trim() ?? ""
      if (!quote) {
        fixes.push({ id: flag.id, append: wording })
        continue
      }
      const location = here.location as { start?: number; end?: number } | null
      const stored =
        typeof location?.start === "number" &&
        typeof location?.end === "number" &&
        text.slice(location.start, location.end) === here.quoted_text
          ? { start: location.start, end: location.end }
          : null
      const place = stored ?? locateQuote(text, quote)
      if (place) fixes.push({ id: flag.id, ...place, text: wording })
    }
    if (fixes.length === 0) return 0

    const { doc, applied } = applyFixes(version.rich_text, fixes)
    if (applied.length === 0) return 0
    const { error } = await admin
      .from("submission_drafts")
      // The words stored for the version no longer match the draft; written copy is read from the document.
      .update({ rich_text: doc as unknown as Json, extracted_text: null })
      .eq("submission_id", submissionId)
    if (error) throw new Error(error.message)
    return applied.length
  } catch (error) {
    console.error("couldn't put the suggested wording into the draft", submissionId, error)
    return 0
  }
}
