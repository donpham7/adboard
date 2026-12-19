import "server-only"

import { getCurrentUser } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

import { toActivityItems, type ActivityContext, type ActivityItem } from "./activity"

/**
 * A submission's history for the Activity tab, oldest first. Reads with the person's own
 * client, so the database only returns what they're allowed to see. Pass `flagNumbers`
 * (flag id → the number the flags panel shows) so the feed's "flag 2" matches the panel;
 * without it flags are named by title alone.
 */
export async function loadActivity(
  submissionId: string,
  flagNumbers?: Map<string, number>,
): Promise<ActivityItem[]> {
  const [viewer, supabase] = await Promise.all([getCurrentUser(), createClient()])

  const [eventsResult, flagsResult, versionsResult] = await Promise.all([
    supabase
      .from("audit_events")
      .select("id, occurred_at, action, actor_id, actor_kind, version_id, flag_id, metadata")
      .eq("submission_id", submissionId)
      .order("id", { ascending: true }),
    supabase.from("flags").select("id, rule:rules!flags_rule_fk(title)").eq("submission_id", submissionId),
    supabase.from("submission_versions").select("id, version_number").eq("submission_id", submissionId),
  ])
  if (eventsResult.error) console.error("activity load failed", submissionId, eventsResult.error.message)
  const events = eventsResult.data ?? []

  // Everyone the sentences name: who acted, and who an assignment moved between.
  const ids = new Set<string>()
  for (const event of events) {
    if (event.actor_id) ids.add(event.actor_id)
    const m = event.metadata
    if (event.action === "submission.assigned" && m && typeof m === "object" && !Array.isArray(m)) {
      for (const key of ["to", "from"] as const) {
        const id = m[key]
        if (typeof id === "string") ids.add(id)
      }
    }
  }

  const people: ActivityContext["people"] = new Map()
  if (ids.size > 0) {
    // Partners can't see every profile; anyone missing reads as "Someone".
    const { data } = await supabase.from("profiles").select("id, full_name, email").in("id", [...ids])
    for (const profile of data ?? []) people.set(profile.id, profile.full_name || profile.email)
  }

  const flags: ActivityContext["flags"] = new Map()
  for (const flag of flagsResult.data ?? []) {
    if (!flag.rule?.title) continue
    flags.set(flag.id, { number: flagNumbers?.get(flag.id) ?? null, title: flag.rule.title })
  }

  const versions: ActivityContext["versions"] = new Map(
    (versionsResult.data ?? []).map((v) => [v.id, v.version_number]),
  )

  return toActivityItems(events, { people, flags, versions, viewerId: viewer.id })
}
