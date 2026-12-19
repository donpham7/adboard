"use client"

import { BanIcon, CheckIcon, LockIcon, Undo2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { DecisionState } from "@/lib/review/decision-state"

/**
 * Reject, Request changes and Approve, top right of the submission (design: DecisionButtons).
 * The filled button is always the next step, and a locked decision says why.
 */
export function DecisionButtons({
  state,
  hasNext,
  busy,
  onApprove,
  onRequestChanges,
  onReject,
}: {
  state: DecisionState
  /** Another submission waits: Approve reads "Approve & next". */
  hasNext: boolean
  busy: boolean
  onApprove: () => void
  onRequestChanges: () => void
  onReject: () => void
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {state.approveBlocked ? (
        <span
          className="hidden h-7 items-center gap-1.5 rounded-md border border-warning-border bg-warning-bg px-2 text-xs font-medium whitespace-nowrap text-warning-fg lg:inline-flex"
          id="approve-blocked"
        >
          <LockIcon className="size-3.5" aria-hidden />
          {state.approveBlocked}
        </span>
      ) : null}
      <Button variant="danger-ghost" disabled={busy} onClick={onReject}>
        <BanIcon />
        Reject
      </Button>
      <Button
        variant={state.next === "request_changes" ? "primary" : "secondary"}
        disabled={busy || Boolean(state.requestBlocked)}
        title={state.requestBlocked ?? undefined}
        onClick={onRequestChanges}
      >
        <Undo2Icon />
        Request changes
      </Button>
      <Button
        variant={state.next === "approve" ? "primary" : "secondary"}
        disabled={busy || Boolean(state.approveBlocked)}
        aria-describedby={state.approveBlocked ? "approve-blocked" : undefined}
        title={state.approveBlocked ?? undefined}
        onClick={onApprove}
      >
        <CheckIcon />
        {hasNext ? "Approve & next" : "Approve"}
      </Button>
    </div>
  )
}
