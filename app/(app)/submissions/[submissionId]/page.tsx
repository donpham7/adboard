import { ChevronRightIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Banner } from "@/components/common/banner"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { ActivityFeed } from "@/components/submissions/activity-feed"
import { NoFlags, NotChecked } from "@/components/submissions/flags-panel"
import { RiskScore } from "@/components/submissions/risk-score"
import { StatusBadge } from "@/components/submissions/status-badge"
import { canCreateSubmissions, isCompliance } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { formatExact, formatWhen } from "@/lib/format"
import { numberFlags, type FlagView } from "@/lib/checks/flag-view"
import { loadActivity } from "@/lib/review/load-activity"
import { emptyDoc, isRichTextDoc, type RichTextDoc, type TextSegment } from "@/lib/rich-text/doc"
import {
  CHANNEL_LABEL,
  PRODUCT_LABEL,
  isEditable,
  type SubmissionStatus,
} from "@/lib/submissions/labels"
import { isUuid } from "@/lib/submissions/validate"
import { createClient } from "@/lib/supabase/server"
import { cn } from "cn"

import { AiNotFinished } from "./ai-not-finished"
import { AssigneeMenu } from "./assignee-menu"
import { DraftEditor } from "./draft-editor"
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

const personName = (p: { full_name: string | null; email: string } | null) => p?.full_name || p?.email || null

/** A version's flags in reading order, with their threads, and how its check went. */
async function loadFlags(supabase: Supabase, submissionId: string, versionId: string) {
  const [{ data: rows }, { data: run }] = await Promise.all([
    supabase
      .from("flags")
      .select(
        `id, rule_id, explanation, suggested_fix, source, status, dismiss_reason,
         rule:rules!flags_rule_fk(title, severity, regulation, citation),
         creator:profiles!flags_created_by_fkey(full_name, email),
         occurrences:flag_occurrences(version_id, quoted_text, location),
         comments:flag_comments(id, body, created_at, author:profiles!flag_comments_author_id_fkey(full_name, email))`,
      )
      .eq("submission_id", submissionId),
    supabase
      .from("check_runs")
      .select("status, ai_status")
      .eq("version_id", versionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const flags: FlagView[] = numberFlags(
    (rows ?? []).flatMap((f) => {
      const here = f.occurrences.find((o) => o.version_id === versionId)
      if (!here || !f.rule) return []
      const location = here.location as { start?: number; end?: number } | null
      return [
        {
          id: f.id,
          ruleId: f.rule_id,
          title: f.rule.title,
          severity: f.rule.severity,
          regulation: f.rule.regulation,
          citation: f.rule.citation,
          explanation: f.explanation,
          suggestedFix: f.suggested_fix,
          source: f.source,
          quote: here.quoted_text,
          start: location?.start ?? null,
          end: location?.end ?? null,
          status: f.status,
          dismissReason: f.dismiss_reason,
          addedBy: personName(f.creator),
          comments: [...f.comments]
            .sort((x, y) => x.created_at.localeCompare(y.created_at))
            .map((c) => ({ id: c.id, author: personName(c.author) ?? "Someone", body: c.body, createdAt: c.created_at })),
        },
      ]
    }),
  )
  return { flags, checkStatus: run?.status ?? null, aiStatus: run?.ai_status ?? null }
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
}: {
  params: PageProps<"/submissions/[submissionId]">["params"]
}) {
  const user = await getCurrentUser()
  const { submissionId } = await params
  if (!isUuid(submissionId)) notFound()

  const supabase = await createClient()
  // RLS: only submissions in workspaces this person can see come back.
  const { data: submission } = await supabase
    .from("submissions")
    .select(
      `id, title, status, product, channel, submitted_by, risk_score,
       workspace:workspaces!submissions_workspace_id_fkey(id, name, kind),
       submitter:profiles!submissions_submitted_by_fkey(full_name, email),
       assignee:profiles!submissions_assignee_id_fkey(id, full_name, email),
       draft:submission_drafts(rich_text),
       current:submission_versions!submissions_current_version_fk(
         id, version_number, rich_text, extracted_text, position_map, created_at, submit_note,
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

  const header = (
    <>
      <nav aria-label="Breadcrumb" className="flex shrink-0 items-center gap-1 text-muted-foreground">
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
      {staffView && status === "in_review" ? <RiskScore score={submission.risk_score} label className="shrink-0" /> : null}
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
        loadFlags(supabase, submission.id, current.id),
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
      }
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

  if (!current) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b px-6 py-3">
          <div className="flex min-h-8 min-w-0 flex-1 items-center gap-3">{header}</div>
        </header>
        <div className="mx-auto w-full max-w-[var(--content-measure)] px-6 py-6">
          <Banner tone="neutral" title="This is still a draft">
            It comes to compliance once it’s sent for review.
          </Banner>
        </div>
      </div>
    )
  }

  const reviewing = staffView && status === "in_review"
  const [{ flags, checkStatus, aiStatus }, review] = await Promise.all([
    loadFlags(supabase, submission.id, current.id),
    reviewing ? loadReview(supabase, submission.id, user.id) : null,
  ])
  const activity = await loadActivity(submission.id, new Map(flags.map((f) => [f.id, f.number])))
  const sender = personName(current.author) ?? "someone"
  const submitterName = personName(submission.submitter) ?? "the writer"
  const partner = submission.workspace?.kind === "affiliate"
  const checkRunning = checkStatus === "pending" || checkStatus === "running"
  const setup: ReviewSetup | null = review
    ? { rules: review.rules, hasNext: review.hasNext, submitterName }
    : null

  return (
    <div className="flex h-full flex-col">
      <VersionView
        // A fresh view per version: moving between submissions starts clean.
        key={current.id}
        submissionId={submission.id}
        versionId={current.id}
        versionNumber={current.version_number}
        title={submission.title}
        doc={asDoc(current.rich_text)}
        text={current.extracted_text ?? ""}
        segments={asSegments(current.position_map)}
        flags={flags}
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
              versionId={current.id}
              canRetry={status === "in_review"}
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
            <p className="text-muted-foreground">
              Version {current.version_number} · Sent by {sender} ·{" "}
              <time dateTime={current.created_at} title={formatExact(current.created_at)}>
                {formatWhen(current.created_at)}
              </time>
            </p>
            {current.submit_note ? (
              <div className="rounded-lg border bg-card px-4 py-3">
                <p className="text-xs text-muted-foreground">Note from the sender</p>
                <p className="mt-1 text-[14px] leading-5 whitespace-pre-wrap">{current.submit_note}</p>
              </div>
            ) : null}
          </>
        }
      />
    </div>
  )
}

export default function SubmissionPage({ params }: PageProps<"/submissions/[submissionId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Submission params={params} />
    </Suspense>
  )
}
