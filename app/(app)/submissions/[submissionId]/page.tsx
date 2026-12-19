import { ChevronRightIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Banner } from "@/components/common/banner"
import { Button } from "@/components/ui/button"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { ActivityFeed } from "@/components/submissions/activity-feed"
import { NoFlags, NotChecked } from "@/components/submissions/flags-panel"
import { RiskScore } from "@/components/submissions/risk-score"
import { StatusBadge } from "@/components/submissions/status-badge"
import { canCreateSubmissions, isCompliance } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { formatExact, formatWhen } from "@/lib/format"
import { numberFlags, type FlagView } from "@/lib/checks/flag-view"
import { runStatus } from "@/lib/checks/stale"
import { placeFlag, type VersionFlag } from "@/lib/review/flag-history"
import { loadActivity } from "@/lib/review/load-activity"
import { textToDoc } from "@/lib/content/text"
import { emptyDoc, extractText, isRichTextDoc, type RichTextDoc, type TextSegment } from "@/lib/rich-text/doc"
import {
  CHANNEL_LABEL,
  PRODUCT_LABEL,
  isEditable,
  type SubmissionStatus,
} from "@/lib/submissions/labels"
import { isUuid } from "@/lib/submissions/validate"
import { pickVersions, versionHref } from "@/lib/submissions/versions"
import { wordDiff } from "@/lib/submissions/word-diff"
import { createClient } from "@/lib/supabase/server"
import { cn } from "cn"

import { AiNotFinished } from "./ai-not-finished"
import { AssigneeMenu } from "./assignee-menu"
import { CompareText } from "./compare-text"
import { DraftEditor } from "./draft-editor"
import { SourceDraftEditor } from "./source-draft-editor"
import { SourceOriginal } from "./source-original"
import { VersionMenu } from "./version-menu"
import { VersionView, type ReviewSetup } from "./version-view"

// Sending, checking a draft and "Try again" wait for Claude, with up to 3 attempts.
export const maxDuration = 300

export const metadata: Metadata = { title: "Submission" }

function asDoc(value: unknown): RichTextDoc {
  return isRichTextDoc(value) ? value : emptyDoc()
}

function asSegments(positionMap: unknown): TextSegment[] {
  const segments = (positionMap as { segments?: unknown } | null)?.segments
  return Array.isArray(segments) ? (segments as TextSegment[]) : []
}

type Supabase = Awaited<ReturnType<typeof createClient>>

/** A short-lived private link to a submission's file, for people who can see the submission. */
async function fileLink(supabase: Supabase, path: string | null) {
  if (!path) return null
  const { data } = await supabase.storage.from("submission-files").createSignedUrl(path, 60 * 60)
  return data?.signedUrl ?? null
}

const personName = (p: { full_name: string | null; email: string } | null) => p?.full_name || p?.email || null

/**
 * A version's flags in reading order, with their threads and the version each was first found
 * in; the flags it fixed (`gone`); and how its check went. `versionNumbers` maps every version's
 * id to its number.
 */
async function loadFlags(
  supabase: Supabase,
  submissionId: string,
  version: { id: string; version_number: number },
  versionNumbers: Map<string, number>,
) {
  const [{ data: rows }, { data: run }] = await Promise.all([
    supabase
      .from("flags")
      .select(
        `id, rule_id, explanation, suggested_fix, source, status, dismiss_reason,
         rule:rules!flags_rule_fk(title, severity, regulation, citation),
         creator:profiles!flags_created_by_fkey(full_name, email),
         fixer:profiles!flags_suggested_fix_by_fkey(full_name, email),
         occurrences:flag_occurrences(version_id, quoted_text, location),
         comments:flag_comments(id, body, created_at, author:profiles!flag_comments_author_id_fkey(full_name, email))`,
      )
      .eq("submission_id", submissionId),
    supabase
      .from("check_runs")
      .select("status, ai_status, started_at, created_at")
      .eq("version_id", version.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const here: Omit<VersionFlag, "number">[] = []
  const gone: Omit<FlagView, "number">[] = []
  for (const f of rows ?? []) {
    if (!f.rule) continue
    const occurrences = f.occurrences.map((o) => ({ ...o, versionNumber: versionNumbers.get(o.version_id) ?? 0 }))
    const place = placeFlag(occurrences, f.status, version.version_number)
    if (!place) continue
    const location = place.occurrence.location as { start?: number; end?: number } | null
    const view: Omit<FlagView, "number"> = {
      id: f.id,
      ruleId: f.rule_id,
      title: f.rule.title,
      severity: f.rule.severity,
      regulation: f.rule.regulation,
      citation: f.rule.citation,
      explanation: f.explanation,
      suggestedFix: f.suggested_fix,
      source: f.source,
      quote: place.occurrence.quoted_text,
      start: location?.start ?? null,
      end: location?.end ?? null,
      status: f.status,
      dismissReason: f.dismiss_reason,
      addedBy: personName(f.creator),
      suggestedBy: f.fixer ? personName(f.fixer) : null,
      comments: [...f.comments]
        .sort((x, y) => x.created_at.localeCompare(y.created_at))
        .map((c) => ({ id: c.id, author: personName(c.author) ?? "Someone", body: c.body, createdAt: c.created_at })),
    }
    if (place.kind === "here") here.push({ ...view, firstFound: place.firstFound })
    // Fixed flags keep their old words in the panel, with no highlight in this text.
    else gone.push(view)
  }

  return {
    flags: numberFlags(here),
    gone: numberFlags(gone).map((f) => ({ ...f, start: null, end: null })),
    checkStatus: run ? runStatus(run) : null,
    aiStatus: run?.ai_status ?? null,
  }
}

/** What a compliance reviewer needs to act: rules for Add flag, colleagues, what's next. */
async function loadReview(supabase: Supabase, submissionId: string, userId: string) {
  const [{ data: rules }, { data: staff }, { count }] = await Promise.all([
    supabase.from("rules").select("id, title, severity, kind").eq("active", true).order("title"),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("role", ["compliance_reviewer", "compliance_manager"])
      .order("full_name"),
    supabase
      .from("submissions")
      .select("id", { count: "exact", head: true })
      .eq("status", "in_review")
      .neq("id", submissionId)
      .or(`assignee_id.eq.${userId},assignee_id.is.null`),
  ])
  return {
    rules: rules ?? [],
    staff: (staff ?? []).map((p) => ({ id: p.id, name: personName(p) ?? "" })),
    hasNext: (count ?? 0) > 0,
  }
}

async function Submission({
  params,
  searchParams,
}: {
  params: PageProps<"/submissions/[submissionId]">["params"]
  searchParams: PageProps<"/submissions/[submissionId]">["searchParams"]
}) {
  const user = await getCurrentUser()
  const [{ submissionId }, query] = await Promise.all([params, searchParams])
  if (!isUuid(submissionId)) notFound()

  const supabase = await createClient()
  // RLS: only submissions in workspaces this person can see come back.
  const { data: submission } = await supabase
    .from("submissions")
    .select(
      `id, title, status, content_type, product, channel, submitted_by, risk_score,
       workspace:workspaces!submissions_workspace_id_fkey(id, name, kind),
       submitter:profiles!submissions_submitted_by_fkey(full_name, email),
       assignee:profiles!submissions_assignee_id_fkey(id, full_name, email),
       draft:submission_drafts(rich_text, source_url, email_subject, email_html, file_path, file_name, file_mime, file_size, extracted_text),
       current:submission_versions!submissions_current_version_fk(id, version_number),
       versions:submission_versions!submission_versions_submission_id_fkey(
         id, version_number, rich_text, extracted_text, position_map, created_at, submit_note,
         source_url, email_subject, email_html, file_path, file_name, file_mime, file_size,
         author:profiles!submission_versions_created_by_fkey(full_name, email)
       )`,
    )
    .eq("id", submissionId)
    .maybeSingle()
  if (!submission) notFound()

  const status = submission.status as SubmissionStatus
  const current = submission.current
  const editing = isEditable(status) && canCreateSubmissions(user.role)
  const staffView = isCompliance(user.role)
  const nextVersion = (current?.version_number ?? 0) + 1
  const versionNumbers = new Map(submission.versions.map((v) => [v.id, v.version_number]))

  // Which sent version to show (?v=) and what to compare it with (?compare=); drafts edit the latest.
  const latest = current?.version_number ?? 0
  const picked = pickVersions([...versionNumbers.values()], latest, query)
  const viewed = submission.versions.find((v) => v.version_number === picked.viewed) ?? null
  const isLatest = viewed?.id === current?.id

  const header = (
    <>
      <nav aria-label="Breadcrumb" className="hidden shrink-0 items-center gap-1 text-muted-foreground xl:flex">
        <Link
          href={`/workspace/${submission.workspace?.id}`}
          className="rounded-sm hover:text-foreground"
        >
          {submission.workspace?.name}
        </Link>
        <ChevronRightIcon className="size-3.5" aria-hidden />
      </nav>
      <h1 className="min-w-24 truncate text-[15px] leading-[22px] font-semibold">{submission.title}</h1>
      <StatusBadge status={status} className="shrink-0" />
      {staffView && status === "in_review" ? <RiskScore score={submission.risk_score} label className="hidden shrink-0 xl:inline-flex" /> : null}
      <span
        className={cn(
          "hidden min-w-0 shrink-[4] truncate text-muted-foreground lg:inline",
          staffView && status === "in_review" && "lg:hidden",
        )}
      >
        {editing ? `Editing version ${nextVersion} · ` : null}
        {PRODUCT_LABEL[submission.product]} · {CHANNEL_LABEL[submission.channel]}
      </span>
    </>
  )

  if (editing) {
    let sentBack = null
    if (status === "changes_requested" && current) {
      const [{ flags }, { data: decision }] = await Promise.all([
        loadFlags(supabase, submission.id, current, versionNumbers),
        supabase
          .from("review_decisions")
          .select("note, decider:profiles!review_decisions_decided_by_fkey(full_name, email)")
          .eq("version_id", current.id)
          .eq("decision", "changes_requested")
          .order("decided_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      sentBack = {
        flags: flags.filter((f) => f.status === "confirmed"),
        by: personName(decision?.decider ?? null) ?? "The reviewer",
        note: decision?.note ?? null,
        versionNumber: current.version_number,
        text: submission.versions.find((v) => v.id === current.id)?.extracted_text ?? null,
      }
    }
    const draft = submission.draft
    if (submission.content_type !== "rich_text") {
      return (
        <div className="flex h-full flex-col">
          <SourceDraftEditor
            submissionId={submission.id}
            workspaceId={submission.workspace?.id ?? ""}
            contentType={submission.content_type}
            initial={{
              sourceUrl: draft?.source_url ?? null,
              emailSubject: draft?.email_subject ?? null,
              emailHtml: draft?.email_html ?? null,
              fileName: draft?.file_name ?? null,
              fileMime: draft?.file_mime ?? null,
              fileSize: draft?.file_size ?? null,
              fileUrl: await fileLink(supabase, draft?.file_path ?? null),
              words: draft?.extracted_text ?? null,
            }}
            header={header}
            canDelete={status === "draft" && submission.submitted_by === user.id}
            sentBack={sentBack}
          />
        </div>
      )
    }
    return (
      <div className="flex h-full flex-col">
        <DraftEditor
          submissionId={submission.id}
          initialDoc={asDoc(submission.draft?.rich_text)}
          header={header}
          canDelete={status === "draft" && submission.submitted_by === user.id}
          title={submission.title}
          sentBack={sentBack}
        />
      </div>
    )
  }

  if (!current || !viewed) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b px-6 py-3">
          <div className="flex min-h-8 min-w-0 flex-1 items-center gap-3 overflow-hidden">{header}</div>
        </header>
        <div className="mx-auto w-full max-w-[var(--content-measure)] px-6 py-6">
          <Banner tone="neutral" title="This is still a draft">
            It comes to compliance once it’s sent for review.
          </Banner>
        </div>
      </div>
    )
  }

  // Only the latest version is reviewed; earlier ones are for reading.
  const reviewing = staffView && status === "in_review" && isLatest
  const [{ flags, gone, checkStatus, aiStatus }, review] = await Promise.all([
    loadFlags(supabase, submission.id, viewed, versionNumbers),
    reviewing ? loadReview(supabase, submission.id, user.id) : null,
  ])
  const activity = await loadActivity(submission.id, new Map(flags.map((f) => [f.id, f.number])))
  const comparedWith =
    picked.compare === null ? null : submission.versions.find((v) => v.version_number === picked.compare)
  const sender = personName(viewed.author) ?? "someone"
  const submitterName = personName(submission.submitter) ?? "the writer"
  const partner = submission.workspace?.kind === "affiliate"
  const checkRunning = checkStatus === "pending" || checkStatus === "running"
  // Written copy keeps its editor document; everything else shows the words read from it.
  const richText = submission.content_type === "rich_text"
  const viewedDoc = richText ? asDoc(viewed.rich_text) : textToDoc(viewed.extracted_text ?? "")
  const viewedSegments = richText ? asSegments(viewed.position_map) : extractText(viewedDoc).segments
  const viewedFileUrl = richText ? null : await fileLink(supabase, viewed.file_path)
  const setup: ReviewSetup | null = review
    ? { rules: review.rules, hasNext: review.hasNext, submitterName }
    : null

  return (
    <div className="flex h-full flex-col">
      <VersionView
        // A fresh view per version: moving between versions or submissions starts clean.
        key={viewed.id}
        submissionId={submission.id}
        versionId={viewed.id}
        versionNumber={viewed.version_number}
        title={submission.title}
        doc={viewedDoc}
        text={viewed.extracted_text ?? ""}
        segments={viewedSegments}
        flags={flags}
        gone={gone}
        readOnly={!isLatest}
        compareView={
          comparedWith ? (
            <CompareText
              parts={wordDiff(comparedWith.extracted_text ?? "", viewed.extracted_text ?? "")}
              from={comparedWith.version_number}
              to={viewed.version_number}
              closeHref={versionHref(submission.id, { viewed: viewed.version_number, latest })}
            />
          ) : null
        }
        header={header}
        headerRight={
          review ? (
            <AssigneeMenu
              submissionId={submission.id}
              assignee={
                submission.assignee
                  ? { id: submission.assignee.id, name: personName(submission.assignee) ?? "" }
                  : null
              }
              staff={review.staff}
              currentUserId={user.id}
            />
          ) : null
        }
        checkRunning={checkRunning}
        review={setup}
        replyHint={
          staffView && partner
            ? `Reply… ${submission.workspace?.name} sees this`
            : staffView
              ? "Reply…"
              : "Reply to the reviewer…"
        }
        panelStatus={
          checkStatus === "failed" ? (
            "The automatic check didn’t finish. Review the copy yourself."
          ) : checkStatus === "done" && aiStatus === "failed" ? (
            <AiNotFinished
              submissionId={submission.id}
              versionId={viewed.id}
              canRetry={status === "in_review" && isLatest}
            />
          ) : null
        }
        empty={
          checkStatus === "done" ? (
            <NoFlags>
              {aiStatus === "failed"
                ? "The rules found no issues in this version."
                : "No issues found in this version."}
            </NoFlags>
          ) : checkRunning ? (
            <NotChecked>Checking for issues…</NotChecked>
          ) : (
            <NotChecked>This version hasn’t been checked automatically.</NotChecked>
          )
        }
        activity={<ActivityFeed items={activity} />}
        above={
          <>
            {isLatest ? null : (
              <Banner
                tone="neutral"
                title={`You’re looking at version ${viewed.version_number}`}
                action={
                  <Button size="sm" nativeButton={false} render={<Link href={versionHref(submission.id, { viewed: latest, latest })} />}>
                    Go to version {latest}
                  </Button>
                }
              >
                Version {latest} is the latest.
              </Banner>
            )}
            <p className="flex flex-wrap items-center gap-x-1 text-muted-foreground">
              {versionNumbers.size > 1 ? (
                <VersionMenu
                  submissionId={submission.id}
                  versions={[...versionNumbers.values()]}
                  viewed={viewed.version_number}
                  compare={picked.compare}
                />
              ) : (
                <>Version {viewed.version_number}</>
              )}{" "}
              · Sent by {sender} ·{" "}
              <time dateTime={viewed.created_at} title={formatExact(viewed.created_at)}>
                {formatWhen(viewed.created_at)}
              </time>
            </p>
            <SourceOriginal
              type={submission.content_type}
              sourceUrl={viewed.source_url}
              emailSubject={viewed.email_subject}
              emailHtml={viewed.email_html}
              fileName={viewed.file_name}
              fileSize={viewed.file_size}
              fileUrl={viewedFileUrl}
            />
            {viewed.submit_note ? (
              <div className="rounded-lg border bg-card px-4 py-3">
                <p className="text-xs text-muted-foreground">Note from the sender</p>
                <p className="mt-1 text-[14px] leading-5 whitespace-pre-wrap">{viewed.submit_note}</p>
              </div>
            ) : null}
          </>
        }
      />
    </div>
  )
}

export default function SubmissionPage({ params, searchParams }: PageProps<"/submissions/[submissionId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Submission params={params} searchParams={searchParams} />
    </Suspense>
  )
}
