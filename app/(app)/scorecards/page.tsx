import { GaugeIcon } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { canSeeScorecards } from "@/lib/auth/roles"
import { requireRole } from "@/lib/auth/session"

export const metadata: Metadata = { title: "Partner scorecards" }

async function Scorecards() {
  await requireRole(canSeeScorecards)
  return (
    <>
      <PageHeader
        title="Partner scorecards"
        description="How often each partner’s marketing passes review the first time."
      />
      <div className="px-8 pb-8">
        <div className="rounded-lg border bg-card">
          <EmptyState
            icon={GaugeIcon}
            title="Not enough to score yet"
            description="A partner’s scorecard fills in after its first 5 decisions."
          />
        </div>
      </div>
    </>
  )
}

export default function ScorecardsPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={4} />}>
      <Scorecards />
    </Suspense>
  )
}
