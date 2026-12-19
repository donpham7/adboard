"use client"

import { useState, useTransition } from "react"

import { Banner } from "@/components/common/banner"
import { Field } from "@/components/common/field"
import { NativeSelect } from "@/components/common/native-select"
import { SeverityBadge } from "@/components/submissions/severity-badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import type { FlagView } from "@/lib/checks/flag-view"
import { NOTE_MAX } from "@/lib/submissions/labels"
import { REASON_MAX } from "@/lib/review/validate"

type Result = { ok: true } | { ok: false; error: string }

/** A dialog that needs a written reason: dismissing a flag, rejecting a submission. */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  label,
  confirmLabel,
  destructive = false,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  label: string
  confirmLabel: string
  destructive?: boolean
  onSubmit: (reason: string) => Promise<Result>
}) {
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (next) {
          setError(null)
          setReason("")
        }
      }}
    >
      <DialogContent>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            startTransition(async () => {
              const result = await onSubmit(reason)
              if (!result.ok) setError(result.error)
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {error ? <Banner tone="danger" title={error} /> : null}
          <Field label={label} htmlFor="decision-reason">
            <Textarea
              id="decision-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={REASON_MAX}
              rows={3}
              required
              autoFocus
            />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" variant={destructive ? "destructive" : "primary"} disabled={pending || !reason.trim()}>
              {pending ? "Saving…" : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Request changes: the confirmed flags go back to the writer, with an optional note. */
export function RequestChangesDialog({
  open,
  onOpenChange,
  flags,
  submitterName,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  flags: FlagView[]
  submitterName: string
  onSubmit: (note: string) => void
}) {
  const [note, setNote] = useState("")
  const first = submitterName.split(" ")[0] || submitterName

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (next) setNote("")
      }}
    >
      <DialogContent>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            onSubmit(note)
          }}
        >
          <DialogHeader>
            <DialogTitle>Request changes</DialogTitle>
            <DialogDescription>
              {submitterName} gets {flags.length === 1 ? "this flag" : "these flags"} with the suggested wording, plus
              your note.
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col divide-y rounded-md border">
            {flags.map((f) => (
              <li key={f.id} className="flex items-center gap-2 px-3 py-2">
                <span className="grid h-4 min-w-4 place-items-center rounded-sm bg-muted-foreground px-1 text-[10px] font-semibold text-white tabular-nums">
                  {f.number}
                </span>
                <span className="min-w-0 flex-1 truncate">{f.title}</span>
                <SeverityBadge severity={f.severity} plain />
              </li>
            ))}
          </ul>
          <Field
            label={`Note to ${first}`}
            htmlFor="changes-note"
            hint="Optional. Each flag already explains the problem and the fix."
          >
            <Textarea
              id="changes-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={NOTE_MAX}
              rows={3}
              placeholder="Anything to add?"
            />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" variant="primary">
              Send and open next
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export type RuleOption = { id: string; title: string; severity: "high" | "medium" | "low"; kind: string }

/** Add flag: the reviewer picks the rule the selected words break, or "Something else". */
export function AddFlagDialog({
  open,
  onOpenChange,
  quote,
  rules,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  quote: string
  rules: RuleOption[]
  onSubmit: (ruleId: string, note: string) => Promise<Result>
}) {
  const [ruleId, setRuleId] = useState("")
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  // Opened from the page (not a trigger), so start fresh each time it opens.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setError(null)
      setRuleId("")
      setNote("")
    }
  }
  const manual = rules.find((r) => r.id === ruleId)?.kind === "manual"
  const listed = [...rules.filter((r) => r.kind !== "manual"), ...rules.filter((r) => r.kind === "manual")]

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            startTransition(async () => {
              const result = await onSubmit(ruleId, note)
              if (!result.ok) setError(result.error)
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>Add flag</DialogTitle>
            <DialogDescription>The writer sees this flag and your explanation.</DialogDescription>
          </DialogHeader>
          {error ? <Banner tone="danger" title={error} /> : null}
          <blockquote className="line-clamp-4 border-l-2 pl-3 text-[14px] leading-5 text-muted-foreground italic">
            “{quote}”
          </blockquote>
          <Field label="What’s wrong" htmlFor="flag-rule">
            <NativeSelect id="flag-rule" value={ruleId} onChange={(e) => setRuleId(e.target.value)} required>
              <option value="" disabled>
                Choose the problem
              </option>
              {listed.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field
            label={manual ? "Explain the problem" : "Explanation"}
            htmlFor="flag-note"
            hint={
              manual
                ? "Required. Say what’s wrong and how to fix it."
                : "Optional. Leave it empty to use the rule’s own explanation."
            }
          >
            <Textarea
              id="flag-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              rows={3}
              required={manual}
            />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" variant="primary" disabled={pending || !ruleId || (manual && !note.trim())}>
              {pending ? "Adding…" : "Add flag"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
