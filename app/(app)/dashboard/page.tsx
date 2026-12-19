import { BarChart3Icon } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { canSeeDashboard } from "@/lib/auth/roles"
import { requireRole } from "@/lib/auth/session"

export const metadata: Metadata = { title: "Dashboard" }

async function Dashboard() {
  await requireRole(canSeeDashboard)
  return (
    <>
      <PageHeader title="Dashboard" description="How the team is doing on review." />
      <div className="px-8 pb-8">
        <div className="rounded-lg border bg-card">
          <EmptyState
            icon={BarChart3Icon}
            title="No data yet"
            description="Numbers appear here once submissions have been reviewed."
          />
        </div>
      </div>
    </>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={4} />}>
      <Dashboard />
    </Suspense>
  )
}
