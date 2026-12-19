"use client"

import { EllipsisIcon, SearchCheckIcon, SendIcon, Trash2Icon } from "lucide-react"
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react"
import { toast } from "sonner"

import { Banner } from "@/components/common/banner"
import { Field } from "@/components/common/field"
import { RichTextEditor } from "@/components/editor/rich-text-editor"
import { FlagsPanel, NoFlags, NotChecked } from "@/components/submissions/flags-panel"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { flagsToHighlights, type FlagView, type Highlight } from "@/lib/checks/flag-view"
import { formatTime } from "@/lib/format"
import { extractText, isEmptyDoc, type RichTextDoc } from "@/lib/rich-text/doc"
import { NOTE_MAX } from "@/lib/submissions/labels"

import { checkDraft, deleteDraft, saveDraft, submitDraft } from "../actions"
import { addComment } from "../review-actions"

/** How long typing must pause before the draft saves. */
const SAVE_DELAY_MS = 1000
const RETRY_DELAY_MS = 4000

type SaveState = "saved" | "unsaved" | "saving" | "error"

const SAVE_LABEL: Record<SaveState, string> = {
  saved: "Saved",
  unsaved: "Saving…",
  saving: "Saving…",
  error: "Couldn’t save. Trying again…",
}

/**
 * Draft mode (design: /submissions/[id] draft mode): the header with Send for
 * review, and the editor that saves about a second after typing stops.
 */
export function DraftEditor({
  submissionId,
  initialDoc,
  header,
  canDelete,
  title,
  sentBack,
}: {
  submissionId: string
  initialDoc: RichTextDoc
  /** Breadcrumb, title, status and version, rendered on the server. */
  header: ReactNode
  canDelete: boolean
  title: string
  /** After a reviewer requested changes: what they confirmed, who, and their note. */
  sentBack?: { flags: FlagView[]; by: string; note: string | null; versionNumber: number } | null
}) {
  const docRef = useRef(initialDoc)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inFlight = useRef<Promise<boolean> | null>(null)
  const dirty = useRef(false)
  // The retry after a failed save calls the latest save through this ref.
  const retry = useRef<() => void>(() => {})
  const [saveState, setSaveState] = useState<SaveState>("saved")
  const [locked, setLocked] = useState<string | null>(null)
  const [empty, setEmpty] = useState(() => isEmptyDoc(initialDoc))
  const [sendOpen, setSendOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [check, setCheck] = useState<{
    flags: FlagView[]
    highlights: Highlight[]
    checkedAt: string
    aiFinished: boolean
  } | null>(null)
  const [checking, setChecking] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // With changes requested, the panel starts on the reviewer's flags; a check switches it.
  const [panel, setPanel] = useState<"review" | "check">(sentBack?.flags.length ? "review" : "check")

  const save = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    // One save at a time; if one is running, wait for it and save again if needed.
    if (inFlight.current) await inFlight.current
    if (!dirty.current) return true

    dirty.current = false
    setSaveState("saving")
    const run = saveDraft(submissionId, docRef.current).then((result) => {
      if (result.ok) {
        setSaveState(dirty.current ? "unsaved" : "saved")
        return true
      }
      dirty.current = true
      if (result.locked) {
        setLocked(result.error)
        return false
      }
      setSaveState("error")
      timer.current = setTimeout(() => retry.current(), RETRY_DELAY_MS)
      return false
    })
    inFlight.current = run
    try {
      return await run
    } finally {
      inFlight.current = null
    }
  }, [submissionId])

  useEffect(() => {
    retry.current = () => void save()
  }, [save])

  function onChange(doc: RichTextDoc) {
    docRef.current = doc
    dirty.current = true
    setEmpty(isEmptyDoc(doc))
    setSaveState("unsaved")
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void save(), SAVE_DELAY_MS)
  }

  /** "Check for issues": the same rules compliance runs, as a private preview. */
  async function runCheck() {
    if (empty) {
      toast.error("Add your copy before you check it.")
      return
    }
    setChecking(true)
    const doc = docRef.current
    await save()
    const result = await checkDraft(submissionId, doc)
    setChecking(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setSelectedId(null)
    setPanel("check")
    setCheck({
      flags: result.flags,
      highlights: flagsToHighlights(result.flags, extractText(doc).segments),
      checkedAt: result.checkedAt,
      aiFinished: result.aiFinished,
    })
  }

  // Warn before leaving with changes that haven't saved yet.
  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) {
      if (dirty.current || inFlight.current) e.preventDefault()
    }
    window.addEventListener("beforeunload", beforeUnload)
    return () => window.removeEventListener("beforeunload", beforeUnload)
  }, [])

  // Save when leaving the page inside the app.
  useEffect(() => {
    return () => {
      if (dirty.current) void saveDraft(submissionId, docRef.current)
    }
  }, [submissionId])

  return (
    <>
      <header className="flex items-center gap-3 border-b px-6 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">{header}</div>
        {canDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" aria-label="More actions" />}
            >
              <EllipsisIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2Icon />
                Delete draft
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <Button variant="secondary" disabled={Boolean(locked) || checking} onClick={() => void runCheck()}>
          <SearchCheckIcon />
          {checking ? "Checking…" : "Check for issues"}
        </Button>
        <Button
          variant="primary"
          disabled={Boolean(locked)}
          onClick={() => {
            if (empty) {
              toast.error("Add your copy before you send it.")
              return
            }
            setSendOpen(true)
          }}
        >
          <SendIcon />
          Send for review
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto flex max-w-[var(--content-measure)] flex-col gap-4">
            {locked ? <Banner tone="info" title={locked} /> : null}
            <RichTextEditor
              content={initialDoc}
              onChange={onChange}
              editable={!locked}
              status={SAVE_LABEL[saveState]}
              label={`${title} copy`}
              highlights={check?.highlights}
              activeId={selectedId}
              onSelectHighlight={setSelectedId}
            />
          </div>
        </div>
        {panel === "review" && sentBack ? (
          <FlagsPanel
            title="To fix"
            flags={sentBack.flags}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onReply={addComment}
            replyHint="Reply to the reviewer…"
            status={
              <span className="flex flex-col gap-1">
                <span>
                  {sentBack.by} requested changes on version {sentBack.versionNumber}. Fix these, then send it again.
                </span>
                {check ? (
                  <button type="button" className="self-start underline" onClick={() => setPanel("check")}>
                    Show your latest check
                  </button>
                ) : null}
              </span>
            }
            banner={sentBack.note ? <Banner tone="neutral" title={`Note from ${sentBack.by}`}>{sentBack.note}</Banner> : null}
            empty={<NoFlags>Nothing left to fix.</NoFlags>}
          />
        ) : (
          <FlagsPanel
            title="Issues"
            flags={check?.flags ?? []}
            selectedId={selectedId}
            onSelect={setSelectedId}
            status={
              <span className="flex flex-col gap-1">
                <span>
                  {check
                    ? `Checked at ${formatTime(check.checkedAt)}. Only you see this; compliance checks again when you send it.`
                    : null}
                </span>
                {check && !check.aiFinished ? (
                  <span>The AI check didn’t finish, so only the rules ran. Check again to try it.</span>
                ) : null}
                {sentBack?.flags.length ? (
                  <button type="button" className="self-start underline" onClick={() => setPanel("review")}>
                    Show what the reviewer sent back
                  </button>
                ) : null}
              </span>
            }
            empty={
              check ? (
                <NoFlags>No issues found by the rules.</NoFlags>
              ) : (
                <NotChecked>
                  Check for issues to see what compliance would flag. Only you see the results.
                </NotChecked>
              )
            }
          />
        )}
      </div>

      <SendDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        onSend={async (note) => {
          const result = await submitDraft(submissionId, docRef.current, note)
          if (result.ok) {
            dirty.current = false
            toast.success("Sent for review")
            setSendOpen(false)
          }
          return result
        }}
        beforeSend={save}
      />
      {canDelete ? (
        <DeleteDialog open={deleteOpen} onOpenChange={setDeleteOpen} submissionId={submissionId} />
      ) : null}
    </>
  )
}

function SendDialog({
  open,
  onOpenChange,
  onSend,
  beforeSend,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSend: (note: string) => Promise<{ ok: boolean; error?: string }>
  beforeSend: () => Promise<boolean>
}) {
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (next) setError(null)
      }}
    >
      <DialogContent>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            startTransition(async () => {
              await beforeSend()
              const result = await onSend(note)
              if (!result.ok) setError(result.error ?? "Couldn’t send it. Try again.")
              else setNote("")
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>Send for review?</DialogTitle>
            <DialogDescription>
              Compliance reviews this version. You can’t edit it while it’s in review; if they ask
              for changes, you’ll edit a new version.
            </DialogDescription>
          </DialogHeader>
          {error ? <Banner tone="danger" title={error} /> : null}
          <Field
            label="Note for the reviewer"
            htmlFor="send-note"
            hint="Optional. For example, when it goes live or what changed."
          >
            <Textarea
              id="send-note"
              value={note}
              maxLength={NOTE_MAX}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
              aria-describedby="send-note-hint"
            />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Sending…" : "Send for review"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteDialog({
  open,
  onOpenChange,
  submissionId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  submissionId: string
}) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this draft?</DialogTitle>
          <DialogDescription>
            It was never sent, so nobody else has seen it. This can’t be undone.
          </DialogDescription>
        </DialogHeader>
        {error ? <Banner tone="danger" title={error} /> : null}
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Keep draft</DialogClose>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await deleteDraft(submissionId)
                if (result && !result.ok) setError(result.error)
              })
            }
          >
            {pending ? "Deleting…" : "Delete draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
