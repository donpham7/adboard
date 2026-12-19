import { ChevronRightIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Banner } from "@/components/common/banner"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { NoFlags, NotChecked } from "@/components/submissions/flags-panel"
import { StatusBadge } from "@/components/submissions/status-badge"
import { canCreateSubmissions } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { formatExact, formatWhen } from "@/lib/format"
import { numberFlags, type FlagView } from "@/lib/checks/flag-view"
import { emptyDoc, isRichTextDoc, type RichTextDoc, type TextSegment } from "@/lib/rich-text/doc"
import {
  CHANNEL_LABEL,
  PRODUCT_LABEL,
  isEditable,
  type SubmissionStatus,
} from "@/lib/submissions/labels"
import { isUuid } from "@/lib/submissions/validate"
import { createClient } from "@/lib/supabase/server"

import { DraftEditor } from "./draft-editor"
import { VersionView } from "./version-view"

export const metadata: Metadata = { title: "Submission" }

function asDoc(value: unknown): RichTextDoc {
  return isRichTextDoc(value) ? value : emptyDoc()
}

function asSegments(positionMap: unknown): TextSegment[] {
  const segments = (positionMap as { segments?: unknown } | null)?.segments
  return Array.isArray(segments) ? (segments as TextSegment[]) : []
}

type Supabase = Awaited<ReturnType<typeof createClient>>

/** The current version's flags, in reading order, and how its rules check went. */
async function loadFlags(supabase: Supabase, submissionId: string, versionId: string) {
  const [{ data: rows }, { data: run }] = await Promise.all([
    supabase
      .from("flags")
      .select(
        `id, rule_id, explanation, suggested_fix, source,
         rule:rules!flags_rule_fk(title, severity, regulation, citation),
         occurrences:flag_occurrences(version_id, quoted_text, location)`,
      )
      .eq("submission_id", submissionId),
    supabase
      .from("check_runs")
      .select("status, finished_at")
      .eq("version_id", versionId)
      .eq("stage", "rules")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const flags = numberFlags(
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
        },
      ]
    }),
  ) satisfies FlagView[]
  return { flags, checkStatus: run?.status ?? null }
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
      `id, title, status, product, channel, submitted_by,
       workspace:workspaces!submissions_workspace_id_fkey(id, name),
       draft:submission_drafts(rich_text),
       current:submission_versions!submissions_current_version_fk(
         id, version_number, rich_text, position_map, created_at, submit_note,
         author:profiles!submission_versions_created_by_fkey(full_name, email)
       )`,
    )
    .eq("id", submissionId)
    .maybeSingle()
  if (!submission) notFound()

  const status = submission.status as SubmissionStatus
  const current = submission.current
  const editing = isEditable(status) && canCreateSubmissions(user.role)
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
      <span className="hidden min-w-0 shrink-[4] truncate text-muted-foreground lg:inline">
        {editing ? `Editing version ${nextVersion} · ` : null}
        {PRODUCT_LABEL[submission.product]} · {CHANNEL_LABEL[submission.channel]}
      </span>
    </>
  )

  if (editing) {
    return (
      <div className="flex h-full flex-col">
        <DraftEditor
          submissionId={submission.id}
          initialDoc={asDoc(submission.draft?.rich_text)}
          header={header}
          canDelete={status === "draft" && submission.submitted_by === user.id}
          title={submission.title}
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

  const { flags, checkStatus } = await loadFlags(supabase, submission.id, current.id)
  const sender = current.author?.full_name || current.author?.email || "someone"

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b px-6 py-3">
        <div className="flex min-h-8 min-w-0 flex-1 items-center gap-3">{header}</div>
      </header>
      <VersionView
        doc={asDoc(current.rich_text)}
        segments={asSegments(current.position_map)}
        flags={flags}
        panelStatus={checkStatus === "failed" ? "The automatic check didn’t finish. Review the copy yourself." : null}
        empty={
          checkStatus === "done" ? (
            <NoFlags>The rules found no issues in this version.</NoFlags>
          ) : (
            <NotChecked>This version hasn’t been checked automatically.</NotChecked>
          )
        }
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
