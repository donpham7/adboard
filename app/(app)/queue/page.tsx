import { CircleCheckIcon } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { isCompliance } from "@/lib/auth/roles"
import { requireRole } from "@/lib/auth/session"
import { QUEUE_VIEWS, parseQueueView } from "@/lib/queue/views"

export const metadata: Metadata = { title: "Review queue" }

async function Queue({ searchParams }: { searchParams: PageProps<"/queue">["searchParams"] }) {
  await requireRole(isCompliance)
  const view = parseQueueView((await searchParams).view)

  return (
    <>
      <PageHeader title={QUEUE_VIEWS[view]} description="Overdue first, then riskiest." />
      <div className="px-8 pb-8">
        <div className="rounded-lg border bg-card">
          <EmptyState
            icon={CircleCheckIcon}
            title="You’re all caught up"
            description="New submissions land here as they arrive, riskiest first."
          />
        </div>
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
