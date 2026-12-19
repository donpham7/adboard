import { formatExact, formatWhen } from "@/lib/format"
import {
  SOMETHING_ELSE_RULE_ID,
  SUGGESTION_WINDOW_DAYS,
  groupSuggestions,
  type SuggestionFlag,
} from "@/lib/rules/suggestions"
import { createClient } from "@/lib/supabase/server"

import { SuggestionCard, type SuggestionCardView } from "./suggestion-card"

const DAY = 24 * 60 * 60 * 1000

const personName = (p: { full_name: string | null; email: string } | null) => p?.full_name || p?.email || null

/** Reviewers' "Something else" flags from the last 90 days that no rule has been made from yet. */
async function loadSuggestions() {
  const supabase = await createClient()
  // After createClient (which waits for the request), so the clock is read at request time.
  const now = new Date()
  const since = new Date(now.getTime() - SUGGESTION_WINDOW_DAYS * DAY).toISOString()

  const [{ data: rows }, { data: rules }] = await Promise.all([
    supabase
      .from("flags")
      .select(
        `id, explanation, created_by, created_at,
         creator:profiles!flags_created_by_fkey(full_name, email),
         submission:submissions!flags_submission_id_fkey(id, title),
         occurrences:flag_occurrences(quoted_text, version:submission_versions(version_number))`,
      )
      .eq("rule_id", SOMETHING_ELSE_RULE_ID)
      .neq("status", "dismissed")
      .gte("created_at", since)
      .order("created_at", { ascending: false }),
    supabase.from("rules").select("source_flag_ids"),
  ])

  const flags: SuggestionFlag[] = (rows ?? []).flatMap((f) => {
    if (!f.submission) return []
    // A flag can carry over to later versions; the words it was first raised on are the reviewer's.
    const first = [...f.occurrences]
      .filter((o) => o.quoted_text?.trim())
      .sort((a, b) => (a.version?.version_number ?? 0) - (b.version?.version_number ?? 0))[0]
    if (!first?.quoted_text) return []
    return [
      {
        id: f.id,
        quote: first.quoted_text,
        note: f.explanation,
        reviewerId: f.created_by,
        reviewerName: personName(f.creator),
        submissionId: f.submission.id,
        submissionTitle: f.submission.title,
        createdAt: f.created_at,
      },
    ]
  })

  const used = (rules ?? []).flatMap((r) => r.source_flag_ids)
  return { suggestions: groupSuggestions(flags, used), now }
}

/** Suggested rules from reviewers' "Something else" flags. Nothing at all when there are none. */
export async function SuggestedRules() {
  const { suggestions, now } = await loadSuggestions()
  if (suggestions.length === 0) return null

  // Dates are worded here, on the server, so the page reads the same before and after it loads.
  const views: SuggestionCardView[] = suggestions.map((s) => ({
    ...s,
    lastSeenLabel: formatWhen(s.lastSeen, now),
    lastSeenExact: formatExact(s.lastSeen),
    notes: s.notes.map((n) => ({ ...n, whenLabel: formatWhen(n.createdAt, now) })),
  }))

  return (
    <section aria-labelledby="suggested-rules-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id="suggested-rules-heading" className="text-[15px] leading-[22px] font-semibold">
          Suggested rules
        </h2>
        <p className="text-muted-foreground">
          Problems reviewers flagged as “Something else”. Make one a rule so the check catches it next time.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {views.map((s) => (
          <SuggestionCard key={s.key} suggestion={s} />
        ))}
      </ul>
    </section>
  )
}
