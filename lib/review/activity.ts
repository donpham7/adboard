import type { Json } from "@/lib/supabase/database.types"

// The Activity tab (design/DESIGN.md "ActivityFeed"): the audit log for one submission,
// written as plain sentences. Pure, so the wording is unit-tested without a database.

export type ActivityIcon =
  | "created"
  | "sent"
  | "check"
  | "check-failed"
  | "claimed"
  | "assigned"
  | "flag"
  | "confirmed"
  | "dismissed"
  | "reopened"
  | "fixed"
  | "outdated"
  | "comment"
  | "wording"
  | "approved"
  | "changes"
  | "rejected"
  | "withdrawn"
  | "moved"
  | "other"

export type ActivityItem = {
  id: string
  icon: ActivityIcon
  /** Who did it, shown in bold before `text`; null for the system ("Automatic check found…"). */
  who: string | null
  /** The rest of the sentence: "sent version 2 for review". */
  text: string
  /** Their reason or note, shown quoted underneath; null when there isn't one. */
  detail: string | null
  /** When it happened (ISO timestamp). */
  time: string
}

/** The audit_events columns the feed reads. */
export type ActivityEvent = {
  id: number
  occurred_at: string
  action: string
  actor_id: string | null
  actor_kind: "user" | "system"
  version_id: string | null
  flag_id: string | null
  metadata: Json | null
}

export type ActivityContext = {
  /** Profile id → display name. People missing here read as "Someone". */
  people: Map<string, string>
  /** Flag id → its number in the flags panel (null when unknown) and its plain title. */
  flags: Map<string, { number: number | null; title: string }>
  /** Version id → version number, for events whose metadata doesn't carry it. */
  versions?: Map<string, number>
  /** The person reading, who is called "you". */
  viewerId?: string | null
}

type Meta = Record<string, Json | undefined>

function meta(event: ActivityEvent): Meta {
  const m = event.metadata
  return m && typeof m === "object" && !Array.isArray(m) ? (m as Meta) : {}
}

function str(value: Json | undefined): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null
}

function num(value: Json | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

/** Turns audit events into feed items, oldest first. System flags fold into their check's sentence. */
export function toActivityItems(events: ActivityEvent[], ctx: ActivityContext): ActivityItem[] {
  const sorted = [...events].sort((a, b) => a.id - b.id)

  const person = (id: string | null | undefined, subject: boolean) => {
    if (id && ctx.viewerId && id === ctx.viewerId) return subject ? "You" : "you"
    if (id) {
      const name = ctx.people.get(id)
      if (name) return name
    }
    return subject ? "Someone" : "someone"
  }

  // "flag 2" + ": Promises guaranteed approval", split so the verb can go in between.
  const flagParts = (id: string | null) => {
    const flag = id ? ctx.flags.get(id) : undefined
    if (!flag) return { head: "a flag", tail: "" }
    if (flag.number !== null) return { head: `flag ${flag.number}`, tail: `: ${flag.title}` }
    return { head: `the “${flag.title}” flag`, tail: "" }
  }
  const flagName = (id: string | null) => {
    const { head, tail } = flagParts(id)
    return head + tail
  }
  const flagSentence = (id: string | null, predicate: string) => {
    const { head, tail } = flagParts(id)
    return `${head.charAt(0).toUpperCase()}${head.slice(1)} ${predicate}${tail}`
  }

  const versionOf = (event: ActivityEvent, m: Meta) =>
    num(m.version_number) ?? (event.version_id ? (ctx.versions?.get(event.version_id) ?? null) : null)

  // How many flags a check found when its event doesn't say: the system flags written
  // for the same version after it, up to the next check.
  const countSystemFlags = (index: number) => {
    const check = sorted[index]
    let count = 0
    for (const next of sorted.slice(index + 1)) {
      if (next.action.startsWith("check.")) break
      if (next.action === "flag.created" && next.actor_kind === "system" && next.version_id === check.version_id) {
        count++
      }
    }
    return count
  }

  const items: ActivityItem[] = []

  sorted.forEach((event, index) => {
    const m = meta(event)
    const system = event.actor_kind === "system" || event.actor_id === null
    const who = system ? null : person(event.actor_id, true)
    const item = (icon: ActivityIcon, text: string, detail: string | null = null, by: string | null = who) => {
      items.push({ id: String(event.id), icon, who: by, text, detail, time: event.occurred_at })
    }
    const checker = str(m.stage) === "ai" ? "AI review" : "Automatic check"

    switch (event.action) {
      case "submission.created":
        return item("created", "started a draft")

      case "submission.submitted":
      case "submission.version_created": {
        const version = versionOf(event, m)
        return item("sent", version ? `sent version ${version} for review` : "sent it for review", str(m.note))
      }

      case "check.completed": {
        const found = num(m.flags) ?? countSystemFlags(index)
        return item(
          "check",
          found === 0 ? `${checker} found no issues` : `${checker} found ${plural(found, "issue", "issues")}`,
          null,
          null,
        )
      }

      case "check.failed":
        return item(
          "check-failed",
          checker === "AI review" ? "The AI review didn’t finish" : "The automatic check didn’t finish",
          null,
          null,
        )

      case "flag.created":
        // Flags from a check are counted in the check's sentence instead of one line each.
        if (system) return
        return item("flag", `added ${flagName(event.flag_id)}`)

      case "flag.confirmed":
        return item("confirmed", `confirmed ${flagName(event.flag_id)}`)

      case "flag.dismissed":
        return item("dismissed", `dismissed ${flagName(event.flag_id)}`, str(m.reason))

      case "flag.reopened":
        return item("reopened", `reopened ${flagName(event.flag_id)}`)

      case "flag.resolved":
        return system
          ? item("fixed", flagSentence(event.flag_id, "was fixed"))
          : item("fixed", `marked ${flagName(event.flag_id)} as fixed`)

      case "flag.outdated":
        return item("outdated", flagSentence(event.flag_id, "no longer applies"), null, null)

      case "flag.comment_added":
        return item("comment", `replied on ${flagName(event.flag_id)}`)

      case "flag.wording_changed":
        return item(
          "wording",
          system
            ? `Claude suggested wording for ${flagName(event.flag_id)}`
            : `suggested wording for ${flagName(event.flag_id)}`,
        )

      case "submission.claimed":
        return item("claimed", "started reviewing")

      case "submission.assigned": {
        const to = str(m.to)
        return item("assigned", to ? `assigned it to ${person(to, false)}` : "unassigned it")
      }

      case "review.approved": {
        const version = versionOf(event, m)
        return item("approved", version ? `approved version ${version}` : "approved it", str(m.note))
      }

      case "review.changes_requested":
        return item("changes", "requested changes", str(m.note))

      case "review.rejected":
        return item("rejected", "rejected it", str(m.note) ?? str(m.reason))

      case "submission.withdrawn":
        return item("withdrawn", "withdrew it")

      case "submission.moved":
        return item("moved", "moved it to another folder")

      // Nothing to show: a deleted draft has no page, and a check starting is followed by its result.
      case "submission.deleted_draft":
      case "check.started":
        return

      default:
        return item("other", system ? "Something changed" : "made a change")
    }
  })

  return items
}
