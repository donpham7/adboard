"use client"

import {
  EllipsisIcon,
  ExternalLinkIcon,
  FileUpIcon,
  Loader2Icon,
  RefreshCwIcon,
  SearchCheckIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Banner } from "@/components/common/banner"
import { Field } from "@/components/common/field"
import { RichTextEditor } from "@/components/editor/rich-text-editor"
import type { WordingUse } from "@/components/submissions/flags-panel"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { flagsToHighlights } from "@/lib/checks/flag-view"
import { textToDoc } from "@/lib/content/text"
import { extractText } from "@/lib/rich-text/doc"
import {
  EMAIL_HTML_MAX,
  FILE_RULES,
  draftFilePath,
  fileProblem,
  formatBytes,
  safeFileName,
  type FileType,
} from "@/lib/submissions/content"
import type { ContentType } from "@/lib/submissions/labels"
import { createClient } from "@/lib/supabase/client"

import { checkDraftSource, readDraftWords, saveDraftSource, setDraftFile, submitSource } from "../actions"
import {
  DeleteDialog,
  DraftPanel,
  SendDialog,
  type DraftCheckView,
  type SentBack,
} from "./draft-editor"

export type DraftSource = {
  sourceUrl: string | null
  emailSubject: string | null
  emailHtml: string | null
  fileName: string | null
  fileMime: string | null
  fileSize: number | null
  /** A short-lived link to the draft's current file, to preview it. */
  fileUrl: string | null
  /** The words already read from it, if they have been. */
  words: string | null
}

/** The words read from the page, email or file: what gets checked and sent. */
type Words =
  | { kind: "none" }
  | { kind: "reading" }
  | { kind: "ready"; text: string }
  | { kind: "error"; error: string }

/** Ads made outside Adboard are fixed in the original, so wording is copied, not applied. */
const COPY_WORDING: WordingUse = { kind: "copy" }

const SAVE_DELAY_MS = 1000

/**
 * Draft mode for a web page, email, PDF or image: add the page, email or file, and its words
 * are read and shown straight away; check it; send it. After a check, the issues are
 * highlighted on those words.
 */
export function SourceDraftEditor({
  submissionId,
  workspaceId,
  contentType,
  initial,
  header,
  canDelete,
  sentBack,
}: {
  submissionId: string
  workspaceId: string
  contentType: Exclude<ContentType, "rich_text">
  initial: DraftSource
  header: ReactNode
  canDelete: boolean
  sentBack?: SentBack | null
}) {
  const [source, setSource] = useState(initial)
  const [locked, setLocked] = useState<string | null>(null)
  const [sendOpen, setSendOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<(DraftCheckView & { text: string }) | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panel, setPanel] = useState<"review" | "check">(sentBack?.flags.length ? "review" : "check")
  // Saving the page or email happens in the source panel; this waits for it before checking or sending.
  const pendingSave = useRef<() => Promise<boolean>>(async () => true)

  const hasContent =
    contentType === "url"
      ? Boolean(source.sourceUrl)
      : contentType === "email"
        ? Boolean(source.emailHtml?.trim())
        : Boolean(source.fileName)

  const [words, setWords] = useState<Words>(
    initial.words !== null ? { kind: "ready", text: initial.words } : { kind: "none" },
  )
  const reads = useRef(0)

  // Reads the words as soon as there's something to read. Only the latest read counts.
  const readWords = useCallback(
    async (again = false) => {
      const read = ++reads.current
      setWords({ kind: "reading" })
      const result = await readDraftWords(submissionId, again)
      if (read !== reads.current) return
      setWords(result.ok ? { kind: "ready", text: result.text } : { kind: "error", error: result.error })
    },
    [submissionId],
  )

  /** The content changed: earlier results no longer apply, and its words are read again. */
  function contentSaved(present: boolean) {
    setCheck(null)
    if (present) void readWords()
    else {
      reads.current++
      setWords({ kind: "none" })
    }
  }

  // A draft from before words were kept (or whose read failed) is read when it opens.
  const readOnOpen = useRef(initial.words === null && hasContent && !locked)
  useEffect(() => {
    if (!readOnOpen.current) return
    readOnOpen.current = false
    void readWords()
  }, [readWords])
  const reading = words.kind === "reading"

  const missing =
    contentType === "url"
      ? "Add the page’s web address first."
      : contentType === "email"
        ? "Add the email first."
        : `Upload the ${contentType === "pdf" ? "PDF" : "image"} first.`

  async function runCheck() {
    if (!(await pendingSave.current())) return
    if (!hasContent) {
      toast.error(missing)
      return
    }
    setChecking(true)
    const result = await checkDraftSource(submissionId)
    setChecking(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    const doc = textToDoc(result.text)
    setSelectedId(null)
    setPanel("check")
    setWords({ kind: "ready", text: result.text })
    setCheck({
      flags: result.flags,
      highlights: flagsToHighlights(result.flags, extractText(doc).segments),
      checkedAt: result.checkedAt,
      aiFinished: result.aiFinished,
      text: result.text,
    })
  }

  // The words read, with the latest check's issues on them once there is one.
  const shownText = check?.text ?? (words.kind === "ready" ? words.text : null)
  const wordsDoc = useMemo(
    () => (shownText === null ? null : { doc: textToDoc(shownText), key: `words-${shownText.length}-${shownText.slice(0, 40)}` }),
    [shownText],
  )
  // What the reviewer checked, with their flags marked, until the writer checks again.
  const sentBackView = useMemo(() => {
    if (!sentBack?.text) return null
    const doc = textToDoc(sentBack.text)
    return { doc, highlights: flagsToHighlights(sentBack.flags, extractText(doc).segments) }
  }, [sentBack])
  const showSentBack = panel === "review" && sentBackView !== null

  return (
    <>
      <header className="flex items-center gap-3 border-b px-6 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">{header}</div>
        {canDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="More actions" />}>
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
        <Button variant="secondary" disabled={Boolean(locked) || checking || reading} onClick={() => void runCheck()}>
          <SearchCheckIcon />
          {checking ? "Checking…" : "Check for issues"}
        </Button>
        <Button
          variant="primary"
          disabled={Boolean(locked) || reading}
          onClick={async () => {
            if (!(await pendingSave.current())) return
            if (!hasContent) {
              toast.error(missing)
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
            {contentType === "url" ? (
              <UrlSource
                submissionId={submissionId}
                value={source.sourceUrl}
                disabled={Boolean(locked)}
                onSaved={(sourceUrl) => {
                  setSource((s) => ({ ...s, sourceUrl }))
                  contentSaved(Boolean(sourceUrl))
                }}
                onLocked={setLocked}
                registerSave={(fn) => (pendingSave.current = fn)}
              />
            ) : contentType === "email" ? (
              <EmailSource
                submissionId={submissionId}
                subject={source.emailSubject}
                html={source.emailHtml}
                disabled={Boolean(locked)}
                onSaved={(emailSubject, emailHtml) => {
                  setSource((s) => ({ ...s, emailSubject, emailHtml }))
                  contentSaved(Boolean(emailHtml))
                }}
                onLocked={setLocked}
                registerSave={(fn) => (pendingSave.current = fn)}
              />
            ) : (
              <FileSource
                submissionId={submissionId}
                workspaceId={workspaceId}
                type={contentType}
                source={source}
                disabled={Boolean(locked)}
                onSaved={(file) => {
                  setSource((s) => ({ ...s, ...file }))
                  contentSaved(true)
                }}
                onLocked={setLocked}
              />
            )}

            {showSentBack && sentBack ? (
              <section aria-label="What the reviewer checked" className="flex flex-col gap-2">
                <h2 className="text-[13px] font-medium">What the reviewer checked (version {sentBack.versionNumber})</h2>
                <p className="-mt-1 text-xs text-muted-foreground">
                  The flagged words are marked. Fix them in the original, then send it again.
                </p>
                <RichTextEditor
                  key="sent-back"
                  content={sentBackView.doc}
                  editable={false}
                  label="What the reviewer checked"
                  highlights={sentBackView.highlights}
                  activeId={selectedId}
                  onSelectHighlight={setSelectedId}
                />
              </section>
            ) : words.kind === "reading" ? (
              <section aria-label="Reading the words" className="flex items-center gap-2 rounded-lg border bg-card p-4 text-[13px] text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" aria-hidden />
                {contentType === "url"
                  ? "Reading the page…"
                  : contentType === "email"
                    ? "Reading the email…"
                    : contentType === "pdf"
                      ? "Reading the PDF… A scanned PDF can take a minute."
                      : "Reading the words in the image…"}
              </section>
            ) : words.kind === "error" ? (
              <Banner
                tone="danger"
                title="We couldn’t read it"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void readWords(true)}>
                    Try again
                  </Button>
                }
              >
                {words.error}
              </Banner>
            ) : wordsDoc ? (
              <section aria-label={check ? "The words we checked" : "The words we read"} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[13px] font-medium">{check ? "The words we checked" : "The words we read"}</h2>
                  {contentType === "url" && !locked ? (
                    <Button size="sm" variant="ghost" onClick={() => void readWords(true)}>
                      <RefreshCwIcon />
                      Read the page again
                    </Button>
                  ) : null}
                </div>
                <p className="-mt-1 text-xs text-muted-foreground">
                  {contentType === "url"
                    ? "Read from the page when you added it. If the page has changed since, read it again."
                    : contentType === "email"
                      ? "The subject line, then the email’s text."
                      : contentType === "pdf"
                        ? "Read from the PDF."
                        : "Read from the image. Check it against the image above."}{" "}
                  This is what gets checked and sent.
                </p>
                <RichTextEditor
                  key={check?.checkedAt ?? wordsDoc.key}
                  content={wordsDoc.doc}
                  editable={false}
                  label={check ? "The words we checked" : "The words we read"}
                  highlights={check?.highlights}
                  activeId={selectedId}
                  onSelectHighlight={setSelectedId}
                />
              </section>
            ) : null}
          </div>
        </div>
        <DraftPanel
          panel={panel}
          onPanel={(next) => {
            setSelectedId(null)
            setPanel(next)
          }}
          sentBack={sentBack}
          check={check}
          selectedId={selectedId}
          onSelect={setSelectedId}
          wordingUse={COPY_WORDING}
        />
      </div>

      <SendDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        onSend={async (note) => {
          const result = await submitSource(submissionId, note)
          if (result.ok) {
            toast.success("Sent for review")
            setSendOpen(false)
          }
          return result
        }}
        beforeSend={() => pendingSave.current()}
      />
      {canDelete ? <DeleteDialog open={deleteOpen} onOpenChange={setDeleteOpen} submissionId={submissionId} /> : null}
    </>
  )
}

/** A web address, saved when the field loses focus or Enter is pressed. */
function UrlSource({
  submissionId,
  value,
  disabled,
  onSaved,
  onLocked,
  registerSave,
}: {
  submissionId: string
  value: string | null
  disabled: boolean
  onSaved: (url: string | null) => void
  onLocked: (message: string) => void
  registerSave: (save: () => Promise<boolean>) => void
}) {
  const [draft, setDraft] = useState(value ?? "")
  const [saved, setSaved] = useState(value ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(): Promise<boolean> {
    if (draft.trim() === saved) return true
    setSaving(true)
    const result = await saveDraftSource(submissionId, { kind: "url", sourceUrl: draft })
    setSaving(false)
    if (!result.ok) {
      if (result.locked) onLocked(result.error)
      setError(result.error)
      return false
    }
    setError(null)
    const normalized = draft.trim() ? (/^[a-z][a-z0-9+.-]*:/i.test(draft.trim()) ? draft.trim() : `https://${draft.trim()}`) : ""
    setSaved(normalized)
    setDraft(normalized)
    onSaved(normalized || null)
    return true
  }

  // The header's Check and Send wait for this field to save first.
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => registerSave(() => saveRef.current()), [registerSave])

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <Field
        label="Web address"
        htmlFor="source-url"
        hint="The page as people will see it. We read it as soon as you add it."
        error={error ?? undefined}
      >
        <Input
          id="source-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://www.example.com/personal-loans"
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void save()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              void save()
            }
          }}
          aria-invalid={error ? true : undefined}
        />
      </Field>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        {saving ? <span>Saving…</span> : saved ? <span>Saved</span> : null}
        {saved ? (
          <a href={saved} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-3 hover:text-foreground">
            Open the page
            <ExternalLinkIcon className="size-3" aria-hidden />
          </a>
        ) : null}
      </div>
    </section>
  )
}

/** The email's subject and HTML: pasted, or read from an .eml file. Saves as you type. */
function EmailSource({
  submissionId,
  subject: initialSubject,
  html: initialHtml,
  disabled,
  onSaved,
  onLocked,
  registerSave,
}: {
  submissionId: string
  subject: string | null
  html: string | null
  disabled: boolean
  onSaved: (subject: string | null, html: string | null) => void
  onLocked: (message: string) => void
  registerSave: (save: () => Promise<boolean>) => void
}) {
  const [subject, setSubject] = useState(initialSubject ?? "")
  const [html, setHtml] = useState(initialHtml ?? "")
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved")
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef({ subject: initialSubject ?? "", html: initialHtml ?? "" })

  async function save(): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current)
    if (!dirty.current) return true
    dirty.current = false
    setStatus("saving")
    const { subject: s, html: h } = latest.current
    const result = await saveDraftSource(submissionId, { kind: "email", subject: s, html: h })
    if (!result.ok) {
      dirty.current = true
      setStatus("error")
      setError(result.error)
      if (result.locked) onLocked(result.error)
      return false
    }
    setError(null)
    setStatus("saved")
    onSaved(s.trim() || null, h.trim() ? h : null)
    return true
  }

  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => registerSave(() => saveRef.current()), [registerSave])

  function changed(next: { subject?: string; html?: string }) {
    latest.current = { ...latest.current, ...next }
    if (next.subject !== undefined) setSubject(next.subject)
    if (next.html !== undefined) setHtml(next.html)
    dirty.current = true
    setStatus("saving")
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void saveRef.current(), SAVE_DELAY_MS)
  }

  async function readEml(file: File) {
    try {
      const { default: PostalMime } = await import("postal-mime")
      const email = await PostalMime.parse(await file.arrayBuffer())
      const body = email.html ?? (email.text ? `<pre>${escapeHtml(email.text)}</pre>` : "")
      if (!body.trim()) {
        toast.error("We couldn’t find the email’s message in that file.")
        return
      }
      if (body.length > EMAIL_HTML_MAX) {
        toast.error("This email is too large. Remove big inline images and try again.")
        return
      }
      changed({ subject: email.subject ?? "", html: body })
      toast.success("Email added from the file")
    } catch {
      toast.error("We couldn’t read that file. Save the email as .eml and try again.")
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {status === "saving" ? "Saving…" : status === "error" ? "Couldn’t save. Try again." : "Saved"}
        </span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] underline underline-offset-3 has-[:disabled]:cursor-default has-[:disabled]:opacity-50">
          <FileUpIcon className="size-3.5" aria-hidden />
          Upload an .eml file
          <input
            type="file"
            accept=".eml,message/rfc822"
            className="sr-only"
            disabled={disabled}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (file) void readEml(file)
            }}
          />
        </label>
      </div>
      {error ? <Banner tone="danger" title={error} /> : null}
      <Field label="Subject line" htmlFor="email-subject">
        <Input
          id="email-subject"
          value={subject}
          disabled={disabled}
          placeholder="Your 0% intro APR is waiting"
          onChange={(e) => changed({ subject: e.target.value })}
          onBlur={() => void save()}
        />
      </Field>
      <Field label="Email HTML" htmlFor="email-html" hint="Paste the HTML from your email tool.">
        <Textarea
          id="email-html"
          value={html}
          rows={8}
          disabled={disabled}
          placeholder="<html>…</html>"
          onChange={(e) => changed({ html: e.target.value })}
          onBlur={() => void save()}
          aria-describedby="email-html-hint"
        />
      </Field>
      {html.trim() ? (
        <div className="flex flex-col gap-2">
          <button type="button" className="self-start text-[13px] underline underline-offset-3" onClick={() => setPreview((p) => !p)}>
            {preview ? "Hide the email" : "Show the email"}
          </button>
          {preview ? <EmailPreview html={html} /> : null}
        </div>
      ) : null}
    </section>
  )
}

/** The email as designed, in a sandbox: no scripts, no forms, links don't navigate. */
export function EmailPreview({ html }: { html: string }) {
  return (
    <iframe
      title="The email as designed"
      sandbox=""
      srcDoc={html}
      className="h-[480px] w-full rounded-md border bg-white"
    />
  )
}

/** A PDF or image: choose a file, it uploads into the draft's folder, then shows here. */
function FileSource({
  submissionId,
  workspaceId,
  type,
  source,
  disabled,
  onSaved,
  onLocked,
}: {
  submissionId: string
  workspaceId: string
  type: FileType
  source: DraftSource
  disabled: boolean
  onSaved: (file: Pick<DraftSource, "fileName" | "fileMime" | "fileSize" | "fileUrl">) => void
  onLocked: (message: string) => void
}) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const noun = type === "pdf" ? "PDF" : "image"

  async function upload(file: File) {
    const problem = fileProblem(type, file)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setUploading(true)
    const name = safeFileName(file.name)
    const supabase = createClient()
    const { error: uploadError } = await supabase.storage
      .from("submission-files")
      .upload(draftFilePath(workspaceId, submissionId, name), file, { upsert: true, contentType: file.type })
    if (uploadError) {
      setUploading(false)
      setError("The upload didn’t finish. Try again.")
      return
    }
    const result = await setDraftFile(submissionId, { name: file.name, type: file.type, size: file.size })
    setUploading(false)
    if (!result.ok) {
      if (result.locked) onLocked(result.error)
      setError(result.error)
      return
    }
    onSaved({ fileName: name, fileMime: file.type, fileSize: file.size, fileUrl: URL.createObjectURL(file) })
    toast.success(`${type === "pdf" ? "PDF" : "Image"} uploaded`)
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {source.fileName ? (
            <>
              <p className="truncate text-[13px] font-medium">{source.fileName}</p>
              <p className="text-xs text-muted-foreground">
                {source.fileSize ? formatBytes(source.fileSize) : null}
                {source.fileUrl ? (
                  <>
                    {" · "}
                    <a href={source.fileUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-3 hover:text-foreground">
                      Open the {noun}
                    </a>
                  </>
                ) : null}
              </p>
            </>
          ) : (
            <p className="text-muted-foreground">
              No {noun} yet. {type === "pdf" ? "PDFs can be up to 25 MB." : "PNG, JPG, GIF or WebP, up to 5 MB."}
            </p>
          )}
        </div>
        <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-[13px] font-medium hover:bg-muted has-[:disabled]:cursor-default has-[:disabled]:opacity-50">
          <FileUpIcon className="size-3.5" aria-hidden />
          {uploading ? "Uploading…" : source.fileName ? `Replace the ${noun}` : type === "pdf" ? "Choose a PDF" : "Choose an image"}
          <input
            type="file"
            accept={FILE_RULES[type].accept}
            className="sr-only"
            disabled={disabled || uploading}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (file) void upload(file)
            }}
          />
        </label>
      </div>
      {error ? <Banner tone="danger" title={error} /> : null}
      {type === "image" && source.fileUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private, short-lived link to the uploaded file
        <img src={source.fileUrl} alt={`The ad: ${source.fileName ?? "image"}`} className="max-h-[420px] self-start rounded-md border object-contain" />
      ) : null}
    </section>
  )
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}
