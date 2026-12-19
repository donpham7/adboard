"use client"

import {
  CheckIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CopyIcon,
  Loader2Icon,
  MessageSquareIcon,
  PenLineIcon,
  RotateCcwIcon,
  SearchCheckIcon,
  SparklesIcon,
  UserIcon,
} from "lucide-react"
import { useState, useTransition, type ReactNode } from "react"
import { toast } from "sonner"
import { cn } from "cn"

import { PersonAvatar } from "@/components/common/person-avatar"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { FlagView } from "@/lib/checks/flag-view"
import { formatExact, formatWhen } from "@/lib/format"
import { isClosed, reviewProgress } from "@/lib/review/decision-state"
import type { VersionFlag } from "@/lib/review/flag-history"
import { COMMENT_MAX } from "@/lib/review/validate"

import { FlagStatusBadge } from "./flag-status-badge"
import { SeverityBadge } from "./severity-badge"

const MARKER: Record<FlagView["severity"], string> = {
  high: "bg-danger-solid",
  medium: "bg-warning-solid",
  low: "bg-info-solid",
}

type Result = { ok: true } | { ok: false; error: string }

/** A reviewer writing the suggested wording, with Claude's help. */
export type WordingEditing = {
  onSave: (flagId: string, wording: string) => Promise<Result>
  onSuggest: (flagId: string) => Promise<{ ok: true; wording: string } | { ok: false; error: string }>
  /** Flags Claude is writing wording for right now (just added by a reviewer). */
  drafting?: ReadonlySet<string>
}

/** What the writer can do with suggested wording while fixing their ad. */
export type WordingUse =
  /** Text ads: put the wording into the copy. */
  | {
      kind: "apply"
      onUse: (flag: VersionFlag) => void
      /** Swaps the wording back for the flagged words. */
      onRestore?: (flag: VersionFlag) => void
      applied: ReadonlySet<string>
    }
  /** Ads made outside Adboard: copy it, to fix the original. */
  | { kind: "copy" }

/** What a reviewer can do to flags. Leave it out for people who only read. */
export type FlagActions = {
  onConfirm: (id: string) => void
  onDismiss: (id: string) => void
  onReopen: (id: string) => void
}

/**
 * The flags panel on the right of a submission (design: FlagCard). One card per flag in
 * reading order; the selected card opens to show why it matters, better wording and the
 * conversation.
 */
export function FlagsPanel({
  flags,
  selectedId,
  onSelect,
  title = "Flags",
  status,
  empty,
  showStatus = false,
  actions,
  onReply,
  replyHint,
  banner,
  footer,
  activity,
  gone = [],
  readOnly = false,
  wording,
  wordingUse,
}: {
  flags: VersionFlag[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  title?: string
  /** Under the heading, e.g. "Checked at 3:04 PM". */
  status?: ReactNode
  /** Shown when there are no flags. */
  empty: ReactNode
  /** Show each flag's status and the review progress (sent versions). */
  showStatus?: boolean
  actions?: FlagActions
  /** Threads with a reply box; leave out to hide threads. */
  onReply?: (flagId: string, body: string) => Promise<Result>
  /** Placeholder for the reply box. */
  replyHint?: string
  /** Above the cards, e.g. "Every flag is reviewed." */
  banner?: ReactNode
  /** Below the cards, e.g. how to add a flag. */
  footer?: ReactNode
  /** Adds an Activity tab with this content. */
  activity?: ReactNode
  /** Flags this version fixed: no longer in it, though they were in the version before. */
  gone?: VersionFlag[]
  /** Threads can be read but not replied to, e.g. on an earlier version. */
  readOnly?: boolean
  /** Lets a reviewer write the suggested wording. */
  wording?: WordingEditing
  /** Lets the writer use the suggested wording. */
  wordingUse?: WordingUse
}) {
  const [tab, setTab] = useState<"flags" | "activity">("flags")
  const [showClosed, setShowClosed] = useState(false)
  const [showGone, setShowGone] = useState(false)
  const goneOpen = showGone || gone.some((f) => f.id === selectedId)
  const progress = reviewProgress(flags)
  const closedCount = showStatus ? progress.closed : 0
  const visible =
    showStatus && !showClosed ? flags.filter((f) => !isClosed(f.status) || f.id === selectedId) : flags
  const counts = (["high", "medium", "low"] as const)
    .map((s) => [s, flags.filter((f) => f.severity === s).length] as const)
    .filter(([, n]) => n > 0)

  const heading = (
    <>
      {title}
      {flags.length > 0 ? <span className="ml-1.5 text-muted-foreground tabular-nums">{flags.length}</span> : null}
    </>
  )

  return (
    <aside
      aria-label={title}
      className="flex w-[360px] shrink-0 flex-col border-l bg-background xl:w-[var(--flags-panel-width)]"
    >
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 pt-2">
        {activity ? (
          <div role="tablist" aria-label="Panel" className="flex items-end gap-4 self-stretch">
            <PanelTab selected={tab === "flags"} onClick={() => setTab("flags")}>
              {heading}
            </PanelTab>
            <PanelTab selected={tab === "activity"} onClick={() => setTab("activity")}>
              Activity
            </PanelTab>
          </div>
        ) : (
          <h2 className="pb-2 text-[15px] leading-[22px] font-semibold">{heading}</h2>
        )}
        {tab === "flags" && !showStatus ? (
          <div className="flex items-center gap-3 pb-2 text-xs">
            {counts.map(([severity, n]) => (
              <span key={severity} className="flex items-center gap-1">
                <SeverityBadge severity={severity} plain />
                <span className="text-muted-foreground tabular-nums">{n}</span>
              </span>
            ))}
          </div>
        ) : null}
        {tab === "flags" && status ? <div className="w-full pb-2 text-xs text-muted-foreground">{status}</div> : null}
      </div>

      {tab === "activity" ? (
        <div className="flex-1 overflow-y-auto">{activity}</div>
      ) : (
        <>
          {showStatus && flags.length > 0 ? (
            <div className="flex items-center gap-3 border-b px-4 py-2 text-xs text-muted-foreground">
              <span className="whitespace-nowrap">
                Reviewed <span className="font-medium text-foreground tabular-nums">{progress.reviewed}</span> of{" "}
                <span className="tabular-nums">{progress.total}</span>
              </span>
              <span className="h-1 w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className="block h-full rounded-full bg-primary transition-[width]"
                  style={{ width: `${(progress.reviewed / progress.total) * 100}%` }}
                />
              </span>
              {closedCount > 0 ? (
                <label className="ml-auto flex cursor-pointer items-center gap-2 whitespace-nowrap">
                  <input
                    type="checkbox"
                    className="size-3.5 accent-primary"
                    checked={showClosed}
                    onChange={(e) => setShowClosed(e.target.checked)}
                  />
                  Show closed ({closedCount})
                </label>
              ) : null}
            </div>
          ) : null}

          <div className="flex-1 overflow-y-auto p-3">
            {banner ? <div className="mb-3">{banner}</div> : null}
            {flags.length === 0 ? (
              <div className="px-2 py-8 text-center text-muted-foreground">{empty}</div>
            ) : (
              <ol className="flex flex-col gap-2">
                {visible.map((flag) => (
                  <li key={flag.id}>
                    <FlagCard
                      flag={flag}
                      selected={flag.id === selectedId}
                      onSelect={() => onSelect(flag.id === selectedId ? null : flag.id)}
                      showStatus={showStatus}
                      actions={actions}
                      threads={Boolean(onReply)}
                      onReply={readOnly ? undefined : onReply}
                      replyHint={replyHint}
                      wording={readOnly ? undefined : wording}
                      wordingUse={wordingUse}
                    />
                  </li>
                ))}
              </ol>
            )}
            {gone.length > 0 ? (
              <section className="mt-3">
                <button
                  type="button"
                  aria-expanded={goneOpen}
                  onClick={() => setShowGone(!goneOpen)}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:text-foreground"
                >
                  <ChevronRightIcon className={cn("size-3.5 transition-transform", goneOpen && "rotate-90")} aria-hidden />
                  Fixed in this version ({gone.length})
                </button>
                {goneOpen ? (
                  <ol className="mt-1 flex flex-col gap-2">
                    {gone.map((flag) => (
                      <li key={flag.id}>
                        <FlagCard
                          flag={flag}
                          selected={flag.id === selectedId}
                          onSelect={() => onSelect(flag.id === selectedId ? null : flag.id)}
                          showStatus
                          gone
                          threads={Boolean(onReply)}
                        />
                      </li>
                    ))}
                  </ol>
                ) : null}
              </section>
            ) : null}
            {footer ? <div className="mt-3 text-center text-xs text-muted-foreground">{footer}</div> : null}
          </div>
        </>
      )}
    </aside>
  )
}

function PanelTab({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "-mb-px border-b-2 pb-2 text-[13px] leading-[18px] font-medium",
        selected ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  )
}

function FlagCard({
  flag,
  selected,
  onSelect,
  showStatus,
  gone = false,
  actions,
  threads,
  onReply,
  replyHint,
  wording,
  wordingUse,
}: {
  flag: VersionFlag
  selected: boolean
  onSelect: () => void
  showStatus: boolean
  /** Fixed in this version: no number (its words aren't here) and no status badge. */
  gone?: boolean
  actions?: FlagActions
  /** Show the conversation when selected. */
  threads: boolean
  /** The reply box; leave out to only read the thread. */
  onReply?: (flagId: string, body: string) => Promise<Result>
  replyHint?: string
  wording?: WordingEditing
  wordingUse?: WordingUse
}) {
  const closed = showStatus && isClosed(flag.status)
  const tag = gone ? <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /> : null

  // Closed flags collapse to one quiet line until selected.
  if (closed && !selected) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className="flex w-full items-center gap-2 rounded-lg border border-transparent bg-background px-3 py-2 text-left hover:border-border"
      >
        {tag ?? <NumberTag flag={flag} selected={false} muted />}
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{flag.title}</span>
        {gone ? null : <FlagStatusBadge status={flag.status} />}
      </button>
    )
  }

  const canDecide = Boolean(actions) && flag.status === "open"
  const canReopen = Boolean(actions) && (flag.status === "confirmed" || flag.status === "dismissed")
  const showComments = threads && (Boolean(onReply) || flag.comments.length > 0)

  return (
    <article
      data-flag-card={flag.id}
      className={cn("rounded-lg border bg-card transition-shadow", selected && "border-primary shadow-sm ring-1 ring-primary")}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-expanded={selected}
        className="flex w-full flex-col gap-1.5 rounded-lg p-4 pb-3 text-left"
      >
        <span className="flex items-start gap-2">
          {tag ?? <NumberTag flag={flag} selected={selected} />}
          <span className="min-w-0 flex-1 text-[14px] leading-5 font-semibold">{flag.title}</span>
          {showStatus && !gone ? <FlagStatusBadge status={flag.status} /> : null}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-xs text-muted-foreground">
          <SeverityBadge severity={flag.severity} plain />
          <span aria-hidden>·</span>
          <span>{flag.regulation}</span>
          {flag.source !== "rule" ? (
            <>
              <span aria-hidden>·</span>
              <span className="flex items-center gap-1">
                {flag.source === "ai" ? <SparklesIcon className="size-3" aria-hidden /> : <UserIcon className="size-3" aria-hidden />}
                {flag.source === "ai" ? "AI review" : flag.addedBy ? `Added by ${flag.addedBy}` : "Added by a reviewer"}
              </span>
            </>
          ) : null}
          {flag.firstFound ? (
            <>
              <span aria-hidden>·</span>
              <span>First found in version {flag.firstFound}</span>
            </>
          ) : null}
        </span>
        {flag.quote ? (
          <span className="ml-6 line-clamp-2 border-l-2 pl-2 text-[13px] leading-[18px] text-muted-foreground italic">
            “{flag.quote}”
          </span>
        ) : flag.source === "rule" ? (
          <span className="ml-6 text-xs text-muted-foreground">Missing from the copy</span>
        ) : null}
        {gone ? <span className="pl-6 text-xs text-muted-foreground">No longer in this version</span> : null}
        <span className={cn("pl-6 text-[14px] leading-5 whitespace-pre-wrap", !selected && "line-clamp-2")}>
          {flag.explanation}
        </span>
      </button>

      {gone ? null : (
        <SuggestedWording
          flag={flag}
          selected={selected}
          editing={wording && flag.status !== "dismissed" ? wording : undefined}
          use={wordingUse}
        />
      )}

      {selected ? (
        <div className="flex flex-col gap-3 px-4 pb-3 pl-10">
          {flag.status === "dismissed" && flag.dismissReason ? (
            <div className="rounded-md bg-muted px-3 py-2">
              <p className="text-xs text-muted-foreground">Why it was dismissed</p>
              <p className="mt-0.5 text-[14px] leading-5 whitespace-pre-wrap">{flag.dismissReason}</p>
            </div>
          ) : null}
          {flag.citation ? (
            <p className="text-xs text-muted-foreground">
              {flag.regulation} · {flag.citation}
            </p>
          ) : null}
        </div>
      ) : null}

      {canDecide || canReopen || showComments ? (
        <div className="flex items-center gap-1 px-4 pb-3 pl-10">
          {canDecide && actions ? (
            <>
              <Button
                size="sm"
                variant={selected ? "primary" : "secondary"}
                onClick={() => actions.onConfirm(flag.id)}
                title="Confirm (C)"
              >
                <CheckIcon />
                Confirm
              </Button>
              <Button size="sm" variant="ghost" onClick={() => actions.onDismiss(flag.id)} title="Dismiss (D)">
                Dismiss
              </Button>
            </>
          ) : null}
          {canReopen && actions ? (
            <Button size="sm" variant="ghost" onClick={() => actions.onReopen(flag.id)}>
              <RotateCcwIcon />
              Reopen
            </Button>
          ) : null}
          {showComments ? (
            <button
              type="button"
              onClick={selected ? undefined : onSelect}
              className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:text-foreground"
              aria-label={
                flag.comments.length
                  ? `${flag.comments.length} ${flag.comments.length === 1 ? "reply" : "replies"}`
                  : "Comment"
              }
            >
              <MessageSquareIcon className="size-3.5" aria-hidden />
              {flag.comments.length > 0 ? <span className="tabular-nums">{flag.comments.length}</span> : "Comment"}
            </button>
          ) : null}
        </div>
      ) : null}

      {selected && showComments ? <Thread flag={flag} onReply={onReply} hint={replyHint} /> : null}
    </article>
  )
}

/**
 * The wording that fixes a flag: shown on the card, written or improved by the reviewer
 * (with Claude's help), and used or copied by the writer.
 */
function SuggestedWording({
  flag,
  selected,
  editing,
  use,
}: {
  flag: VersionFlag
  selected: boolean
  editing?: WordingEditing
  use?: WordingUse
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [saving, startSaving] = useTransition()
  const fix = flag.suggestedFix

  async function ask() {
    if (!editing || asking) return
    setAsking(true)
    const result = await editing.onSuggest(flag.id)
    setAsking(false)
    if (result.ok) setDraft(result.wording)
    else toast.error(result.error)
  }

  function save() {
    if (!editing || draft === null) return
    startSaving(async () => {
      const result = await editing.onSave(flag.id, draft)
      if (result.ok) setDraft(null)
      else toast.error(result.error)
    })
  }

  // Claude is writing it, just after the reviewer added the flag.
  if (editing?.drafting?.has(flag.id) && draft === null) {
    return (
      <div className="mx-4 mb-3 ml-10 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
        Claude is writing suggested wording…
      </div>
    )
  }

  // The reviewer is writing or changing it.
  if (editing && draft !== null) {
    return (
      <div className="mx-4 mb-3 ml-10 flex flex-col gap-2 rounded-md border bg-background p-2">
        <label htmlFor={`wording-${flag.id}`} className="text-xs text-muted-foreground">
          Suggested wording {flag.quote ? "(replaces the flagged words)" : "(added to the ad)"}
        </label>
        <Textarea
          id={`wording-${flag.id}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1000}
          rows={3}
          disabled={asking}
          autoFocus
          className="text-[14px] leading-5"
        />
        <div className="flex flex-wrap items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => void ask()} disabled={asking || saving}>
            <SparklesIcon />
            {asking ? "Asking Claude…" : "Suggest with Claude"}
          </Button>
          <span className="ml-auto flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={save} disabled={asking || saving}>
              {saving ? "Saving…" : "Save wording"}
            </Button>
          </span>
        </div>
      </div>
    )
  }

  if (!fix) {
    // Only reviewers, on the open card, are offered a way to add it.
    if (!editing || !selected) return null
    return (
      <div className="mx-4 mb-3 ml-10 flex flex-wrap items-center gap-1">
        <Button size="sm" variant="secondary" onClick={() => setDraft("")}>
          <PenLineIcon />
          Write suggested wording
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={asking}
          onClick={async () => {
            setDraft("")
            await ask()
          }}
        >
          <SparklesIcon />
          {asking ? "Asking Claude…" : "Suggest with Claude"}
        </Button>
      </div>
    )
  }

  const applied = use?.kind === "apply" && use.applied.has(flag.id)

  return (
    <div className="mx-4 mb-3 ml-10 rounded-md bg-muted px-3 py-2">
      <p className="text-xs text-muted-foreground">
        Suggested wording{flag.suggestedBy ? ` · by ${flag.suggestedBy}` : null}
        {flag.quote ? null : " · to add"}
      </p>
      <p className={cn("mt-0.5 text-[14px] leading-5 whitespace-pre-wrap", !selected && "line-clamp-3")}>{fix}</p>
      {use || editing ? (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {use?.kind === "apply" ? (
            applied ? (
              <>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <CheckIcon className="size-3.5" aria-hidden />
                  In your copy now
                </span>
                {use.onRestore && flag.quote ? (
                  <Button size="sm" variant="ghost" className="ml-auto" onClick={() => use.onRestore?.(flag)}>
                    <RotateCcwIcon />
                    Put back the original
                  </Button>
                ) : null}
              </>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => use.onUse(flag)}>
                <CheckIcon />
                {flag.quote ? "Use this wording" : "Add to my copy"}
              </Button>
            )
          ) : null}
          {use?.kind === "copy" ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard.writeText(fix).then(
                  () => toast.success("Wording copied"),
                  () => toast.error("Couldn’t copy. Select the wording and copy it yourself."),
                )
              }}
            >
              <CopyIcon />
              Copy wording
            </Button>
          ) : null}
          {editing && selected ? (
            <Button size="sm" variant="ghost" onClick={() => setDraft(fix)}>
              <PenLineIcon />
              Edit wording
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function NumberTag({ flag, selected, muted = false }: { flag: FlagView; selected: boolean; muted?: boolean }) {
  return (
    <span
      className={cn(
        "mt-0.5 grid h-4 min-w-4 shrink-0 place-items-center rounded-sm px-1 text-[10px] leading-none font-semibold text-white tabular-nums",
        selected ? "bg-primary" : muted ? "bg-muted-foreground" : MARKER[flag.severity],
      )}
      aria-label={`Flag ${flag.number}`}
    >
      {flag.number}
    </span>
  )
}

function Thread({
  flag,
  onReply,
  hint,
}: {
  flag: FlagView
  /** Leave out to only read the thread. */
  onReply?: (flagId: string, body: string) => Promise<Result>
  hint?: string
}) {
  const [body, setBody] = useState("")
  const [pending, startTransition] = useTransition()

  function send() {
    if (!body.trim() || pending || !onReply) return
    startTransition(async () => {
      const result = await onReply(flag.id, body)
      if (result.ok) setBody("")
      else toast.error(result.error)
    })
  }

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3">
      {flag.comments.map((c) => (
        <div key={c.id} className="flex gap-2">
          <PersonAvatar name={c.author} />
          <div className="min-w-0">
            <p className="text-xs">
              <span className="font-medium">{c.author}</span>{" "}
              <time className="text-muted-foreground" dateTime={c.createdAt} title={formatExact(c.createdAt)}>
                {formatWhen(c.createdAt)}
              </time>
            </p>
            <p className="text-[14px] leading-5 break-words whitespace-pre-wrap">{c.body}</p>
          </div>
        </div>
      ))}
      {onReply ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                send()
              }
            }}
            placeholder={hint ?? "Reply…"}
            aria-label={`Reply on flag ${flag.number}`}
            maxLength={COMMENT_MAX}
            rows={body ? 3 : 1}
            className="min-h-8 resize-none bg-muted/60 text-[14px] leading-5"
          />
          {body.trim() ? (
            <div className="flex justify-end">
              <Button size="sm" type="submit" variant="secondary" disabled={pending}>
                {pending ? "Sending…" : "Reply"}
              </Button>
            </div>
          ) : null}
        </form>
      ) : null}
    </div>
  )
}

/** Empty states for the panel. */
export function NoFlags({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <CircleCheckIcon className="size-5 text-success-fg" aria-hidden />
      <p>{children}</p>
    </div>
  )
}

export function NotChecked({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <SearchCheckIcon className="size-5" aria-hidden />
      <p>{children}</p>
    </div>
  )
}

/** "To add a flag, select text in the ad." */
export function AddFlagHint() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <PenLineIcon className="size-3.5" aria-hidden />
      To add a flag, select text in the ad
    </span>
  )
}
