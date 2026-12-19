import { CircleCheckIcon, ClockAlertIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { DataTable } from "@/components/common/data-table"
import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { PersonAvatar } from "@/components/common/person-avatar"
import { isCompliance } from "@/lib/auth/roles"
import { requireRole } from "@/lib/auth/session"
import { formatAge, formatExact } from "@/lib/format"
import {
  HIGH_RISK_MIN,
  QUEUE_VIEWS,
  compareQueueItems,
  isOverdue,
  parseQueueView,
} from "@/lib/queue/views"
import { PRODUCT_LABEL } from "@/lib/submissions/labels"
import { createClient } from "@/lib/supabase/server"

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

  const supabase = await createClient()
  let query = supabase
    .from("submissions")
    .select(
      `id, title, product, risk_score,
       workspace:workspaces!inner(name, kind),
       current:submission_versions!submissions_current_version_fk(version_number, created_at),
       assignee:profiles!submissions_assignee_id_fkey(full_name, email)`,
    )
    .eq("status", "in_review")
    .limit(500)
  if (view === "self") query = query.eq("assignee_id", user.id)
  if (view === "unassigned") query = query.is("assignee_id", null)
  if (view === "high-risk") query = query.gte("risk_score", HIGH_RISK_MIN)
  if (view === "affiliates") query = query.eq("workspace.kind", "affiliate")
  const { data } = await query

  const rows = (data ?? [])
    .map((s) => ({ ...s, risk: s.risk_score, waitingSince: s.current?.created_at ?? "" }))
    .sort((a, b) => compareQueueItems(a, b))

  return (
    <>
      <PageHeader
        title={QUEUE_VIEWS[view]}
        description={`${rows.length} waiting · Overdue first, then riskiest.`}
      />
      <div className="px-8 pb-8">
        {rows.length === 0 ? (
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon={CircleCheckIcon}
              title="You’re all caught up"
              description={EMPTY_TEXT[view]}
            />
          </div>
        ) : (
          <DataTable
            label={QUEUE_VIEWS[view]}
            head={[
              { label: "Risk", className: "w-16" },
              { label: "Submission" },
              { label: "Product", className: "w-52" },
              { label: "Assignee", className: "w-40" },
              { label: "Waiting", className: "w-28" },
            ]}
          >
            {rows.map((row) => {
              const overdue = row.waitingSince ? isOverdue(row.waitingSince) : false
              const assignee = row.assignee?.full_name || row.assignee?.email
              return (
                <tr key={row.id} className="relative hover:bg-background">
                  <td className="px-3 tabular-nums">
                    {row.risk ?? <span className="text-muted-foreground">—</span>}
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
                  <td className="px-3">
                    {assignee ? (
                      <span className="flex items-center gap-2">
                        <PersonAvatar name={assignee} />
                        <span className="truncate">{assignee}</span>
                      </span>
                    ) : (
                      <span className="whitespace-nowrap text-muted-foreground">No one yet</span>
                    )}
                  </td>
                  <td className="px-3 whitespace-nowrap tabular-nums">
                    {row.waitingSince ? (
                      <span
                        className={overdue ? "flex items-center gap-1 text-danger-fg" : "text-muted-foreground"}
                        title={formatExact(row.waitingSince)}
                      >
                        {overdue ? <ClockAlertIcon className="size-3.5" aria-hidden /> : null}
                        {formatAge(row.waitingSince)}
                        {overdue ? <span className="sr-only">, overdue</span> : null}
                      </span>
                    ) : null}
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}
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
