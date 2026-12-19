"use client"

import { FlagIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react"
import { toast } from "sonner"

import { Banner } from "@/components/common/banner"
import { RichTextEditor, type TextSelection } from "@/components/editor/rich-text-editor"
import { DecisionButtons } from "@/components/submissions/decision-buttons"
import { AddFlagHint, FlagsPanel, type WordingEditing } from "@/components/submissions/flags-panel"
import { Button } from "@/components/ui/button"
import { flagsToHighlights } from "@/lib/checks/flag-view"
import { decisionState, isClosed, nextToReview, reviewProgress, type FlagStatus } from "@/lib/review/decision-state"
import type { VersionFlag } from "@/lib/review/flag-history"
import { toTextRange, type RichTextDoc, type TextSegment } from "@/lib/rich-text/doc"

import {
  addComment,
  addFlag,
  decide,
  draftFlagWording,
  saveSuggestedWording,
  setFlagStatus,
  startNextReview,
  suggestWording,
} from "../review-actions"
import { AddFlagDialog, ReasonDialog, RequestChangesDialog, type RuleOption } from "./review-dialogs"

export type ReviewSetup = {
  rules: RuleOption[]
  /** Another submission is waiting for this reviewer. */
  hasNext: boolean
  submitterName: string
}

type Selection = { start: number; end: number; quote: string; top: number; left: number }

/**
 * A sent version: the copy with its flagged words highlighted, and the flags panel with
 * threads and history. Selecting a flag or a highlight selects the other. With `review`,
 * compliance staff confirm and dismiss flags, add their own, and decide (design: review mode).
 * An earlier version is `readOnly`: no review, and threads can be read but not replied to.
 */
export function VersionView({
  submissionId,
  versionId,
  versionNumber,
  title,
  doc,
  text,
  segments,
  flags,
  gone,
  header,
  headerRight,
  above,
  activity,
  empty,
  panelStatus,
  checkRunning,
  review,
  replyHint,
  readOnly = false,
  compareView,
}: {
  submissionId: string
  versionId: string
  versionNumber: number
  title: string
  doc: RichTextDoc
  /** The version's plain text, which flag positions refer to. */
  text: string
  segments: TextSegment[]
  flags: VersionFlag[]
  /** Flags this version fixed (they were in the version before). */
  gone?: VersionFlag[]
  /** Breadcrumb, title, status and risk, rendered on the server. */
  header: ReactNode
  /** Before the decisions, e.g. who's reviewing. */
  headerRight?: ReactNode
  /** Shown above the copy: who sent it, the note. */
  above: ReactNode
  activity: ReactNode
  empty: ReactNode
  panelStatus?: ReactNode
  checkRunning: boolean
  review: ReviewSetup | null
  replyHint: string
  readOnly?: boolean
  /** Shown instead of the copy, e.g. the changes since an earlier version. */
  compareView?: ReactNode
}) {
  const router = useRouter()
  const [selectedId, setSelectedId] = useState<string | null>(() => (review ? nextToReview(flags, null) : null))
  const [optimisticFlags, setOptimistic] = useOptimistic(
    flags,
    (state, change: { id: string; status: FlagStatus }) =>
      state.map((f) => (f.id === change.id ? { ...f, status: change.status } : f)),
  )
  const [, startTransition] = useTransition()
  const [deciding, setDeciding] = useState(false)
  const [dismissId, setDismissId] = useState<string | null>(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [changesOpen, setChangesOpen] = useState(false)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [adding, setAdding] = useState<Selection | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const highlights = useMemo(() => {
    const shown = optimisticFlags.filter((f) => !isClosed(f.status) || f.id === selectedId)
    return flagsToHighlights(shown, segments)
  }, [optimisticFlags, segments, selectedId])

  // Flags a reviewer just added, while Claude writes their wording.
  const [drafting, setDrafting] = useState<ReadonlySet<string>>(() => new Set())
  const wording = useMemo<WordingEditing>(
    () => ({ onSave: saveSuggestedWording, onSuggest: suggestWording, drafting }),
    [drafting],
  )
  // Asks Claude once the new flag's card is on screen. Asked sooner, React would hold back
  // the card (and its "writing…" state) until Claude had finished.
  const asked = useRef(new Set<string>())
  useEffect(() => {
    for (const flagId of drafting) {
      if (asked.current.has(flagId) || !optimisticFlags.some((f) => f.id === flagId)) continue
      asked.current.add(flagId)
      void draftFlagWording(flagId).then((drafted) => {
        setDrafting((prev) => {
          const next = new Set(prev)
          next.delete(flagId)
          return next
        })
        if (!drafted.ok) toast.error(drafted.error)
      })
    }
  }, [drafting, optimisticFlags])

  const progress = reviewProgress(optimisticFlags)
  const state = decisionState(progress, checkRunning)
  const confirmed = optimisticFlags.filter((f) => f.status === "confirmed")

  // A check still running finishes in a few seconds; look again until it has.
  useEffect(() => {
    if (!checkRunning) return
    const timer = setInterval(() => router.refresh(), 2000)
    return () => clearInterval(timer)
  }, [checkRunning, router])

  // ---------------------------------------------------------------------------
  // Flags
  // ---------------------------------------------------------------------------

  const changeStatus = useCallback(
    (id: string, status: "confirmed" | "dismissed" | "open", reason?: string) =>
      new Promise<{ ok: true } | { ok: false; error: string }>((resolve) => {
        startTransition(async () => {
          setOptimistic({ id, status })
          const result = await setFlagStatus(id, status, reason)
          if (!result.ok) toast.error(result.error)
          resolve(result)
        })
      }),
    [setOptimistic],
  )

  const confirm = useCallback(
    (id: string) => {
      setSelectedId(nextToReview(optimisticFlags, id))
      void changeStatus(id, "confirmed")
    },
    [changeStatus, optimisticFlags],
  )

  const actions = review
    ? {
        onConfirm: confirm,
        onDismiss: (id: string) => setDismissId(id),
        onReopen: (id: string) => {
          setSelectedId(id)
          void changeStatus(id, "open")
        },
      }
    : undefined

  // ---------------------------------------------------------------------------
  // Decisions: saved right away, then the next submission opens.
  // ---------------------------------------------------------------------------

  async function decideAndMoveOn(decision: "approved" | "changes_requested" | "rejected", note: string, message: string) {
    setDeciding(true)
    const result = await decide(submissionId, versionId, decision, note)
    if (!result.ok) {
      setDeciding(false)
      toast.error(result.error)
      return
    }
    toast.success(message)
    const next = await startNextReview()
    router.push(next ? `/submissions/${next}` : "/queue")
  }

  // ---------------------------------------------------------------------------
  // Add flag: select words in the copy.
  // ---------------------------------------------------------------------------

  const onSelectText = useCallback(
    (sel: TextSelection | null) => {
      const container = contentRef.current
      const range = sel ? toTextRange(segments, sel.from, sel.to) : null
      if (!sel || !range || !container || !text.slice(range.start, range.end).trim()) {
        setSelection(null)
        return
      }
      // Leave out spaces at either end of what was selected.
      let { start, end } = range
      while (start < end && /\s/.test(text[start])) start++
      while (end > start && /\s/.test(text[end - 1])) end--
      const box = container.getBoundingClientRect()
      setSelection({
        start,
        end,
        quote: text.slice(start, end),
        top: sel.rect.bottom - box.top + container.scrollTop + 6,
        left: Math.min(Math.max(sel.rect.left + sel.rect.width / 2 - box.left, 60), box.width - 60),
      })
    },
    [segments, text],
  )

  // ---------------------------------------------------------------------------
  // Keyboard: J / K next and previous flag, C confirm, D dismiss, Esc clear.
  // ---------------------------------------------------------------------------

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return
      const list = optimisticFlags.filter((f) => !isClosed(f.status) || f.id === selectedId)
      const index = list.findIndex((f) => f.id === selectedId)
      if (e.key === "j" || e.key === "k") {
        e.preventDefault()
        const next = list[(index + (e.key === "j" ? 1 : -1) + list.length) % list.length] ?? list[0]
        if (next) setSelectedId(next.id)
      } else if (e.key === "Escape") {
        setSelectedId(null)
      } else if (review && selectedId && optimisticFlags.find((f) => f.id === selectedId)?.status === "open") {
        if (e.key === "c") {
          e.preventDefault()
          confirm(selectedId)
        } else if (e.key === "d") {
          e.preventDefault()
          setDismissId(selectedId)
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [optimisticFlags, selectedId, review, confirm])

  const dismissing = optimisticFlags.find((f) => f.id === dismissId)

  let banner: ReactNode = null
  if (review && checkRunning) {
    banner = (
      <Banner tone="info" title="Checking for issues…">
        Flags appear when the check finishes.
      </Banner>
    )
  } else if (review && optimisticFlags.length > 0 && state.next === "request_changes") {
    banner = (
      <Banner tone="success" title="Every flag is reviewed">
        Request changes sends {confirmed.length === 1 ? "1 issue" : `${confirmed.length} issues`} back to{" "}
        {review.submitterName} and opens your next review.
      </Banner>
    )
  } else if (review && optimisticFlags.length > 0 && state.next === "approve") {
    banner = (
      <Banner tone="success" title="Every flag is closed">
        Approve clears version {versionNumber}
        {review.hasNext ? " and opens your next review" : ""}.
      </Banner>
    )
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b px-6 py-3">
        <div className="flex min-h-8 min-w-0 flex-1 items-center gap-3 overflow-hidden">{header}</div>
        {headerRight}
        {review ? (
          <DecisionButtons
            state={state}
            hasNext={review.hasNext}
            busy={deciding}
            onApprove={() => void decideAndMoveOn("approved", "", `Approved “${title}”`)}
            onRequestChanges={() => setChangesOpen(true)}
            onReject={() => setRejectOpen(true)}
          />
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1">
        <div ref={contentRef} className="relative min-w-0 flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto flex max-w-[var(--content-measure)] flex-col gap-4">
            {above}
            {compareView ?? (
              <RichTextEditor
                content={doc}
                editable={false}
                highlights={highlights}
                activeId={selectedId}
                onSelectHighlight={setSelectedId}
                onSelectText={review ? onSelectText : undefined}
              />
            )}
          </div>
          {review && selection && !compareView ? (
            <div className="absolute z-20 -translate-x-1/2" style={{ top: selection.top, left: selection.left }}>
              <Button
                size="sm"
                variant="primary"
                className="shadow-md"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setAdding(selection)
                  setSelection(null)
                  window.getSelection()?.removeAllRanges()
                }}
              >
                <FlagIcon />
                Add flag
              </Button>
            </div>
          ) : null}
        </div>

        <FlagsPanel
          flags={optimisticFlags}
          gone={gone}
          readOnly={readOnly}
          selectedId={selectedId}
          onSelect={setSelectedId}
          status={panelStatus}
          empty={empty}
          showStatus
          actions={actions}
          wording={review ? wording : undefined}
          onReply={addComment}
          replyHint={replyHint}
          banner={banner}
          footer={review ? <AddFlagHint /> : null}
          activity={activity}
        />
      </div>

      {review ? (
        <>
          <ReasonDialog
            open={Boolean(dismissId)}
            onOpenChange={(open) => {
              if (!open) setDismissId(null)
            }}
            title={dismissing ? `Dismiss flag ${dismissing.number}?` : "Dismiss flag?"}
            description={`${dismissing?.title ?? "This flag"}. ${review.submitterName} will see your reason.`}
            label="Why doesn’t it apply?"
            confirmLabel="Dismiss flag"
            onSubmit={async (reason) => {
              if (!dismissId) return { ok: true }
              const id = dismissId
              setDismissId(null)
              setSelectedId(nextToReview(optimisticFlags, id))
              return changeStatus(id, "dismissed", reason)
            }}
          />
          <ReasonDialog
            open={rejectOpen}
            onOpenChange={setRejectOpen}
            title="Reject this submission?"
            description={`${review.submitterName} sees your reason. A rejected submission can’t be sent again; they’d start a new one.`}
            label="Why is it rejected?"
            confirmLabel="Reject"
            destructive
            onSubmit={async (reason) => {
              if (!reason.trim()) return { ok: false, error: "Say why it’s rejected." }
              setRejectOpen(false)
              void decideAndMoveOn("rejected", reason, `Rejected “${title}”`)
              return { ok: true }
            }}
          />
          <RequestChangesDialog
            open={changesOpen}
            onOpenChange={setChangesOpen}
            flags={confirmed}
            submitterName={review.submitterName}
            onSubmit={(note) => {
              setChangesOpen(false)
              void decideAndMoveOn("changes_requested", note, `Sent changes back to ${review.submitterName}`)
            }}
          />
          <AddFlagDialog
            open={Boolean(adding)}
            onOpenChange={(open) => {
              if (!open) setAdding(null)
            }}
            quote={adding?.quote ?? ""}
            rules={review.rules}
            onSubmit={async (ruleId, note) => {
              if (!adding) return { ok: false, error: "Select the words again." }
              const result = await addFlag({ submissionId, ruleId, start: adding.start, end: adding.end, note })
              if (!result.ok) return result
              setAdding(null)
              toast.success("Flag added")
              // Claude writes wording that fixes it; the card says so meanwhile.
              setDrafting((prev) => new Set(prev).add(result.flagId))
              return { ok: true }
            }}
          />
        </>
      ) : null}
    </>
  )
}
