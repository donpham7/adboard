import { BarChart3Icon } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { DataTable } from "@/components/common/data-table"
import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { PersonAvatar } from "@/components/common/person-avatar"
import { Skeleton } from "@/components/ui/skeleton"
import { canSeeDashboard } from "@/lib/auth/roles"
import { requireRole } from "@/lib/auth/session"
import {
  firstTimeDetail,
  formatCount,
  formatDuration,
  formatRate,
  hasNoDecisions,
  parseThroughput,
  waitingDetail,
} from "@/lib/dashboard/throughput"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Dashboard" }

const DAYS = 30
const TITLE = "Dashboard"
const DESCRIPTION = `How fast ads get reviewed. The last ${DAYS} days, next to the ${DAYS} days before.`

async function Dashboard() {
  await requireRole(canSeeDashboard)
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("throughput", { p_days: DAYS })
  if (error) console.error("throughput failed", error.message)
  const t = parseThroughput(data, DAYS)
  const before = `${t.days} days before`

  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION} />
      <div className="flex flex-col gap-6 px-8 pb-8">
        {error ? (
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon={BarChart3Icon}
              title="Couldn’t load the numbers"
              description="Reload the page to try again."
            />
          </div>
        ) : hasNoDecisions(t) ? (
          <>
            <StatGrid>
              <WaitingTile count={t.waiting.count} detail={waitingDetail(t.waiting)} />
            </StatGrid>
            <div className="rounded-lg border bg-card">
              <EmptyState
                icon={BarChart3Icon}
                title="No decisions yet"
                description={`Numbers appear here once reviewers approve, reject, or send back ads. Nothing was decided in the last ${t.days * 2} days.`}
              />
            </div>
          </>
        ) : (
          <>
            <StatGrid>
              <Stat
                label="Ads reviewed"
                value={formatCount(t.current.reviewed)}
                compare={`${before}: ${formatCount(t.previous.reviewed)}`}
                detail="Approvals, rejections, and send-backs."
              />
              <Stat
                label="Median time to decision"
                value={formatDuration(t.current.medianSeconds)}
                compare={`${before}: ${formatDuration(t.previous.medianSeconds)}`}
                detail="From being sent for review to a decision."
              />
              <Stat
                label="Approved first time"
                value={formatRate(t.current.firstApproved, t.current.firstTotal)}
                compare={`${before}: ${formatRate(t.previous.firstApproved, t.previous.firstTotal)}`}
                detail={firstTimeDetail(t.current)}
              />
              <WaitingTile count={t.waiting.count} detail={waitingDetail(t.waiting)} />
            </StatGrid>

            <section className="flex flex-col gap-2" aria-labelledby="by-reviewer">
              <h2 id="by-reviewer" className="font-semibold">
                By reviewer
                <span className="ml-2 font-normal text-muted-foreground">Last {t.days} days</span>
              </h2>
              {t.reviewers.length ? (
                <DataTable
                  label="Decisions by reviewer"
                  head={[
                    { label: "Reviewer" },
                    { label: "Decisions", className: "w-32 text-right" },
                    { label: "Median time to decision", className: "w-56 text-right" },
                  ]}
                >
                  {t.reviewers.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3">
                        <span className="flex items-center gap-2">
                          <PersonAvatar name={r.name} />
                          <span className="truncate">{r.name}</span>
                        </span>
                      </td>
                      <td className="px-3 text-right tabular-nums">{formatCount(r.decisions)}</td>
                      <td className="px-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatDuration(r.medianSeconds)}
                      </td>
                    </tr>
                  ))}
                </DataTable>
              ) : (
                <p className="text-muted-foreground">No one made a decision in the last {t.days} days.</p>
              )}
            </section>
          </>
        )}
      </div>
    </>
  )
}

function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
}

function Stat({
  label,
  value,
  compare,
  detail,
}: {
  label: string
  value: string
  compare?: string
  detail?: string
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card p-4">
      <p className="text-muted-foreground">{label}</p>
      <p className="text-2xl leading-8 font-semibold tracking-[-0.01em] tabular-nums">{value}</p>
      {compare ? <p className="text-sm text-muted-foreground tabular-nums">{compare}</p> : null}
      {detail ? <p className="text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  )
}

function WaitingTile({ count, detail }: { count: number; detail: string }) {
  return <Stat label="Waiting now" value={formatCount(count)} compare={detail} detail="In review right now." />
}

function DashboardSkeleton() {
  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION} />
      <div className="flex flex-col gap-6 px-8 pb-8" aria-hidden>
        <StatGrid>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2 rounded-lg border bg-card p-4">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-3 w-36" />
            </div>
          ))}
        </StatGrid>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <div className="overflow-hidden rounded-lg border bg-card">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex h-10 items-center gap-4 border-b px-3 last:border-b-0">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="ml-auto h-3 w-12" />
                <Skeleton className="h-3 w-20" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  )
}
