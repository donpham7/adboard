"use client"

import { EllipsisIcon, SearchCheckIcon, SendIcon, Trash2Icon } from "lucide-react"
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react"
import { toast } from "sonner"

import { Banner } from "@/components/common/banner"
import { Field } from "@/components/common/field"
import type { Editor } from "@tiptap/react"

import { flagHighlightsKey } from "@/components/editor/flag-highlights"
import { RichTextEditor } from "@/components/editor/rich-text-editor"
import { FlagsPanel, NoFlags, NotChecked, type WordingUse } from "@/components/submissions/flags-panel"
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
import { flagsToHighlights, placeInText, type FlagView, type Highlight } from "@/lib/checks/flag-view"
import { formatTime } from "@/lib/format"
import { extractText, isEmptyDoc, toDocRange, type RichTextDoc } from "@/lib/rich-text/doc"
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
  sentBack?: SentBack | null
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
  const [check, setCheck] = useState<DraftCheckView | null>(null)
  const [checking, setChecking] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // With changes requested, the panel starts on the reviewer's flags; a check switches it.
  const [panel, setPanel] = useState<"review" | "check">(sentBack?.flags.length ? "review" : "check")
  const editorRef = useRef<Editor | null>(null)
  // Flags whose suggested wording is now in the copy. When an ad is sent back, the server has
  // usually put it in already.
  const [prefilled] = useState(() => wordingAlreadyIn(sentBack, initialDoc))
  const [applied, setApplied] = useState<ReadonlySet<string>>(prefilled)
  // The sent-back flags' words (or the wording that replaced them), found in the copy as it is now.
  const [reviewHighlights, setReviewHighlights] = useState<Highlight[]>(() =>
    sentBackHighlights(sentBack, initialDoc, prefilled),
  )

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
    // Undoing a use takes it back out, so the card offers it again.
    if (applied.size > 0) {
      const text = extractText(doc).text
      const fixes = new Map([...(sentBack?.flags ?? []), ...(check?.flags ?? [])].map((f) => [f.id, f.suggestedFix]))
      const still = [...applied].filter((id) => {
        const fix = fixes.get(id)
        return fix ? text.includes(fix) : false
      })
      if (still.length !== applied.size) setApplied(new Set(still))
    }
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
    setApplied((prev) => new Set([...prev].filter((id) => !id.startsWith("draft-"))))
    setCheck({
      flags: result.flags,
      highlights: flagsToHighlights(result.flags, extractText(doc).segments),
      checkedAt: result.checkedAt,
      aiFinished: result.aiFinished,
    })
  }

  function showPanel(next: "review" | "check") {
    if (next === "review") setReviewHighlights(sentBackHighlights(sentBack, docRef.current, applied))
    setSelectedId(null)
    setPanel(next)
  }

  /** Redraws the reviewer's marks on the copy as it is now: the flagged words, or their wording once in. */
  function remark(editor: Editor, nextApplied: ReadonlySet<string>) {
    const highlights = sentBackHighlights(sentBack, editor.getJSON() as RichTextDoc, nextApplied)
    editor.view.dispatch(editor.state.tr.setMeta(flagHighlightsKey, { highlights }))
    setReviewHighlights(highlights)
  }

  /** "Use this wording": puts a flag's suggested wording into the copy. */
  function applyWording(flag: FlagView) {
    const editor = editorRef.current
    const fix = flag.suggestedFix
    if (!editor || !fix || locked) return
    if (flag.quote) {
      const at =
        flagHighlightsKey.getState(editor.state)?.highlights.find((h) => h.id === flag.id) ??
        findWords(editor.getJSON() as RichTextDoc, flag)
      if (!at) {
        toast.error("Those words aren’t in your copy anymore, so change it yourself.")
        return
      }
      editor.chain().focus().insertContentAt({ from: at.from, to: at.to }, { type: "text", text: fix }).run()
    } else {
      editor
        .chain()
        .focus()
        .insertContentAt(editor.state.doc.content.size, { type: "paragraph", content: [{ type: "text", text: fix }] })
        .run()
    }
    const nextApplied = new Set(applied).add(flag.id)
    setApplied(nextApplied)
    if (panel === "review" && sentBack?.flags.some((f) => f.id === flag.id)) {
      // The mark moves to the wording that's now there.
      remark(editor, nextApplied)
    } else {
      // Its words are fixed, so its mark goes.
      const left = flagHighlightsKey.getState(editor.state)?.highlights.filter((h) => h.id !== flag.id) ?? []
      editor.view.dispatch(editor.state.tr.setMeta(flagHighlightsKey, { highlights: left }))
    }
  }

  /** "Put back the original": swaps the suggested wording for the words the reviewer flagged. */
  function restoreOriginal(flag: FlagView) {
    const editor = editorRef.current
    if (!editor || !flag.quote || !flag.suggestedFix || locked) return
    const at =
      flagHighlightsKey.getState(editor.state)?.highlights.find((h) => h.id === flag.id) ??
      findWords(editor.getJSON() as RichTextDoc, { ...flag, quote: flag.suggestedFix, start: null, end: null })
    if (!at) {
      toast.error("That wording isn’t in your copy anymore, so change it yourself.")
      return
    }
    editor.chain().focus().insertContentAt({ from: at.from, to: at.to }, { type: "text", text: flag.quote }).run()
    const nextApplied = new Set(applied)
    nextApplied.delete(flag.id)
    setApplied(nextApplied)
    remark(editor, nextApplied)
  }

  const wordingUse: WordingUse | undefined = locked
    ? undefined
    : { kind: "apply", onUse: applyWording, onRestore: restoreOriginal, applied }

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
              highlights={panel === "review" && sentBack ? reviewHighlights : check?.highlights}
              activeId={selectedId}
              onSelectHighlight={setSelectedId}
              editorRef={editorRef}
            />
          </div>
        </div>
        <DraftPanel
          panel={panel}
          onPanel={showPanel}
          sentBack={sentBack}
          check={check}
          selectedId={selectedId}
          onSelect={setSelectedId}
          wordingUse={wordingUse}
          prefilled={prefilled.size > 0}
        />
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

export function SendDialog({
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

export function DeleteDialog({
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

export type DraftCheckView = {
  flags: FlagView[]
  highlights: Highlight[]
  checkedAt: string
  aiFinished: boolean
}

export type SentBack = {
  flags: FlagView[]
  by: string
  note: string | null
  versionNumber: number
  /** The words the reviewer checked (that version's text), where the flags' positions point. */
  text: string | null
}

/** Where a flag's words are in the copy now, if they're still there. */
function findWords(doc: RichTextDoc, flag: FlagView) {
  const { text, segments } = extractText(doc)
  const [placed] = placeInText([flag], text)
  return placed.start !== null && placed.end !== null ? toDocRange(segments, placed.start, placed.end) : null
}

/**
 * Marks for the sent-back flags: on their words while those are still in the copy, and on
 * their suggested wording once that's in instead, so the writer sees what changed.
 */
function sentBackHighlights(sentBack: SentBack | null | undefined, doc: RichTextDoc, applied: ReadonlySet<string>) {
  if (!sentBack) return []
  const { text, segments } = extractText(doc)
  const marked = sentBack.flags.map((f) =>
    applied.has(f.id) && f.suggestedFix ? { ...f, quote: f.suggestedFix, start: null, end: null } : f,
  )
  return flagsToHighlights(placeInText(marked, text), segments)
}

/** Sent-back flags whose suggested wording is already in the copy in place of their words. */
function wordingAlreadyIn(sentBack: SentBack | null | undefined, doc: RichTextDoc): ReadonlySet<string> {
  if (!sentBack) return new Set()
  const { text } = extractText(doc)
  return new Set(
    sentBack.flags
      .filter((f) => {
        if (!f.suggestedFix || !text.includes(f.suggestedFix)) return false
        if (!f.quote) return true
        const [placed] = placeInText([f], text)
        return placed.start === null
      })
      .map((f) => f.id),
  )
}

/** The right-hand panel while editing: what the reviewer sent back, or your latest check. */
export function DraftPanel({
  panel,
  onPanel,
  sentBack,
  check,
  selectedId,
  onSelect,
  wordingUse,
  prefilled = false,
}: {
  panel: "review" | "check"
  onPanel: (panel: "review" | "check") => void
  sentBack?: SentBack | null
  check: DraftCheckView | null
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** How the writer uses suggested wording: put it in the copy, or copy it. */
  wordingUse?: WordingUse
  /** The reviewer's suggested wording was put into the copy when it was sent back. */
  prefilled?: boolean
}) {
  return panel === "review" && sentBack ? (
      <FlagsPanel
        title="To fix"
        flags={sentBack.flags}
        selectedId={selectedId}
        onSelect={onSelect}
        onReply={addComment}
        replyHint="Reply to the reviewer…"
        wordingUse={wordingUse}
        status={
          <span className="flex flex-col gap-1">
            <span>
              {prefilled
                ? `${sentBack.by} requested changes on version ${sentBack.versionNumber}. Their suggested wording is already in your copy and marked. Check it reads well, then send it again.`
                : `${sentBack.by} requested changes on version ${sentBack.versionNumber}. The flagged words are marked. Fix these, then send it again.`}
            </span>
            {check ? (
              <button type="button" className="self-start underline" onClick={() => onPanel("check")}>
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
        onSelect={onSelect}
        wordingUse={wordingUse}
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
              <button type="button" className="self-start underline" onClick={() => onPanel("review")}>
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
    )
}
