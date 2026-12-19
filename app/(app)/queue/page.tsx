import { ClockAlertIcon, OctagonAlertIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { DataTable } from "@/components/common/data-table"
import { PageHeader } from "@/components/common/page-header"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { PersonAvatar } from "@/components/common/person-avatar"
import { RiskScore } from "@/components/submissions/risk-score"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { isCompliance } from "@/lib/auth/roles"
import { requireRole } from "@/lib/auth/session"
import { formatAge, formatExact } from "@/lib/format"
import {
  HIGH_RISK_MIN,
  QUEUE_VIEWS,
  compareQueueItems,
  countFlags,
  flagCountText,
  flagSplitText,
  flagTotal,
  isOverdue,
  nextUpItem,
  parseQueueView,
  whyNext,
  type QueueView,
} from "@/lib/queue/views"
import { PRODUCT_LABEL } from "@/lib/submissions/labels"
import { createClient } from "@/lib/supabase/server"

import { ClaimButton, NextUp, type NextUpItem } from "./next-up"

export const metadata: Metadata = { title: "Review queue" }

const EMPTY_TEXT = {
  self: "Nothing is assigned to you. New work shows up under Unassigned.",
  unassigned: "Everything sent for review has a reviewer.",
  "high-risk": "Nothing high risk is waiting.",
  affiliates: "Nothing from partners is waiting.",
} as const

async function Queue({ searchParams }: { searchParams: PageProps<"/queue">["searchParams"] }) {
  const user = await requireRole(isCompliance)
  const view = parseQueueView((await searchParams).view)

  // Everything in review, once: the view filters below, and Up next looks across all of it.
  const supabase = await createClient()
  const { data } = await supabase
    .from("submissions")
    .select(
      `id, title, product, risk_score, assignee_id,
       workspace:workspaces!inner(name, kind),
       current:submission_versions!submissions_current_version_fk(version_number, created_at),
       assignee:profiles!submissions_assignee_id_fkey(full_name, email),
       flags(status, rule:rules!flags_rule_fk(severity))`,
    )
    .eq("status", "in_review")
    .limit(500)

  const now = new Date()
  const all = (data ?? [])
    .map((s) => ({
      ...s,
      risk: s.risk_score,
      waitingSince: s.current?.created_at ?? "",
      assigneeId: s.assignee_id,
      flagCounts: countFlags(s.flags),
    }))
    .sort((a, b) => compareQueueItems(a, b, now))

  const inView: Record<QueueView, (row: (typeof all)[number]) => boolean> = {
    self: (row) => row.assigneeId === user.id,
    unassigned: (row) => row.assigneeId === null,
    "high-risk": (row) => (row.risk ?? 0) >= HIGH_RISK_MIN,
    affiliates: (row) => row.workspace.kind === "affiliate",
  }
  const rows = all.filter(inView[view])

  // Up next is what Start next review opens. Unassigned work this view hides is offered from
  // the "all caught up" card instead, so the card never points at something off screen.
  const next = nextUpItem(all, user.id, now)
  const unassigned = all.filter((row) => row.assigneeId === null).length
  const showNext = next && (next.assigneeId === user.id || rows.some((row) => row.id === next.id))
  const nextItem: NextUpItem | null = showNext
    ? {
        id: next.id,
        risk: next.risk,
        title: next.title,
        workspace: next.workspace.name,
        version: next.current?.version_number ?? 1,
        ...whyNext({ ...next, flags: next.flagCounts }, now),
      }
    : null
  const doneText =
    rows.length === 0
      ? EMPTY_TEXT[view]
      : unassigned
        ? "Nothing is assigned to you."
        : "Nothing is assigned to you, and everything else has a reviewer."

  return (
    <>
      <PageHeader
        title={QUEUE_VIEWS[view]}
        description={`${rows.length} waiting · Overdue first, then riskiest.`}
      />
      <div className="flex flex-col gap-4 px-8 pb-8">
        <NextUp item={nextItem} unassigned={nextItem ? 0 : unassigned} doneText={doneText} />
        {rows.length > 0 ? (
          <DataTable
            label={QUEUE_VIEWS[view]}
            head={[
              { label: "Risk", className: "w-16" },
              { label: "Submission" },
              { label: "Product", className: "w-52" },
              { label: "Flags", className: "w-28" },
              { label: "Assignee", className: "w-44" },
              { label: "Waiting", className: "w-28" },
            ]}
          >
            {rows.map((row) => {
              const overdue = row.waitingSince ? isOverdue(row.waitingSince, now) : false
              const assignee = row.assignee?.full_name || row.assignee?.email
              const flags = row.flagCounts
              return (
                <tr key={row.id} className="relative hover:bg-background">
                  <td className="px-3">
                    <RiskScore score={row.risk} />
                  </td>
                  <td className="px-3">
                    <Link
                      href={`/submissions/${row.id}`}
                      className="flex min-w-0 items-baseline gap-2 after:absolute after:inset-0"
                    >
                      <span className="max-w-[70%] shrink-0 truncate font-medium">{row.title}</span>
                      <span className="min-w-0 truncate text-xs text-muted-foreground">
                        {row.workspace.name} · version {row.current?.version_number ?? 1}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 whitespace-nowrap text-muted-foreground">{PRODUCT_LABEL[row.product]}</td>
                  <td className="px-3 whitespace-nowrap text-muted-foreground tabular-nums">
                    {flagTotal(flags) ? (
                      <Tooltip>
                        <TooltipTrigger
                          render={<span className="relative z-10 inline-flex items-center gap-1" />}
                        >
                          {flags.high ? (
                            <OctagonAlertIcon className="size-3.5 text-danger-fg" aria-hidden />
                          ) : null}
                          {flagCountText(flags)}
                          <span className="sr-only">: {flagSplitText(flags)}</span>
                        </TooltipTrigger>
                        <TooltipContent>{flagSplitText(flags)}</TooltipContent>
                      </Tooltip>
                    ) : (
                      flagCountText(flags)
                    )}
                  </td>
                  <td className="px-3">
                    {assignee ? (
                      <span className="flex items-center gap-2">
                        <PersonAvatar name={assignee} />
                        <span className="truncate">{assignee}</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 whitespace-nowrap text-muted-foreground">
                        No one yet
                        <ClaimButton id={row.id} title={row.title} />
                      </span>
                    )}
                  </td>
                  <td className="px-3 whitespace-nowrap tabular-nums">
                    {row.waitingSince ? (
                      <span
                        className={overdue ? "flex items-center gap-1 text-danger-fg" : "text-muted-foreground"}
                        title={formatExact(row.waitingSince)}
                      >
                        {overdue ? <ClockAlertIcon className="size-3.5" aria-hidden /> : null}
                        {formatAge(row.waitingSince, now)}
                        {overdue ? <span className="sr-only">, overdue</span> : null}
                      </span>
                    ) : null}
                  </td>
                </tr>
              )
            })}
          </DataTable>
        ) : null}
      </div>
    </>
  )
}

export default function QueuePage({ searchParams }: PageProps<"/queue">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Queue searchParams={searchParams} />
    </Suspense>
  )
}
