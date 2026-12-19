"use client"

import Link from "next/link"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { foundLabel, type RuleSuggestion, type SuggestionNote } from "@/lib/rules/suggestions"

import { RuleDialog } from "./rule-dialog"

/** A suggestion with its dates already worded on the server. */
export type SuggestionCardView = Omit<RuleSuggestion, "notes"> & {
  lastSeenLabel: string
  lastSeenExact: string
  notes: (SuggestionNote & { whenLabel: string })[]
}

const NOTES_SHOWN = 1
const SUBMISSIONS_SHOWN = 3

/** "Yesterday" / "Just now" read mid-sentence; dates like "Dec 3" keep their capital. */
const sentenceCase = (label: string) => (/^(Yesterday|Just now)$/.test(label) ? label.toLowerCase() : label)

/** One suggested rule: the words, how often they came up, what reviewers said, and Make a rule. */
export function SuggestionCard({ suggestion: s }: { suggestion: SuggestionCardView }) {
  const [expanded, setExpanded] = useState(false)
  const hiddenNotes = Math.max(0, s.notes.length - NOTES_SHOWN)
  const hiddenSubmissions = Math.max(0, s.submissions.length - SUBMISSIONS_SHOWN)
  const notes = expanded ? s.notes : s.notes.slice(0, NOTES_SHOWN)
  const submissions = expanded ? s.submissions : s.submissions.slice(0, SUBMISSIONS_SHOWN)

  return (
    <li className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="border-l-2 pl-2 text-[15px] leading-[22px] font-medium break-words italic">“{s.quote}”</p>
          <p className="text-xs text-muted-foreground">
            {foundLabel(s)} · Last seen{" "}
            <time dateTime={s.lastSeen} title={s.lastSeenExact}>
              {sentenceCase(s.lastSeenLabel)}
            </time>
          </p>
        </div>
        <RuleDialog
          trigger={<Button size="sm">Make a rule</Button>}
          initial={{
            kind: "banned_phrase",
            title: "",
            phrases: [s.quote],
            description: s.notes[0]?.text ?? "",
            sourceFlagIds: s.flagIds,
          }}
        />
      </div>

      <ul className="flex flex-col gap-2">
        {notes.map((n) => (
          <li key={n.flagId} className="flex flex-col gap-0.5">
            <p className="text-[14px] leading-5 whitespace-pre-wrap">{n.text}</p>
            <p className="text-xs text-muted-foreground">
              {n.by ?? "A reviewer"} · {n.whenLabel}
            </p>
          </li>
        ))}
      </ul>

      <p className="text-xs text-muted-foreground">
        {s.submissions.length === 1 ? "In " : "In: "}
        {submissions.map((sub, i) => (
          <span key={sub.id}>
            {i > 0 ? ", " : null}
            <Link href={`/submissions/${sub.id}`} className="text-foreground hover:underline">
              {sub.title}
            </Link>
          </span>
        ))}
        {!expanded && hiddenSubmissions > 0 ? ` and ${hiddenSubmissions} more` : null}
      </p>

      {hiddenNotes > 0 || hiddenSubmissions > 0 ? (
        <div>
          <Button variant="link" size="xs" className="px-0" onClick={() => setExpanded((v) => !v)}>
            {expanded
              ? "Show less"
              : hiddenNotes > 0
                ? `Show ${hiddenNotes} more ${hiddenNotes === 1 ? "note" : "notes"}`
                : "Show all submissions"}
          </Button>
        </div>
      ) : null}
    </li>
  )
}
