import { Building2Icon, FolderOpenIcon } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { EmptyState } from "@/components/common/empty-state"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { getCurrentUser } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Workspace" }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function Workspace({ params }: { params: PageProps<"/workspace/[workspaceId]">["params"] }) {
  await getCurrentUser()
  const { workspaceId } = await params
  if (!UUID.test(workspaceId)) notFound()

  const supabase = await createClient()
  // RLS: only workspaces this person can see come back.
  const { data: workspace } = await supabase
    .from("workspaces")
    .select("id, name, kind, workspace_members(count)")
    .eq("id", workspaceId)
    .maybeSingle()
  if (!workspace) notFound()

  const people = workspace.workspace_members[0]?.count ?? 0
  const partner = workspace.kind === "affiliate"

  return (
    <>
      <header className="flex items-center gap-3 px-8 pt-6 pb-4">
        <span className="grid size-8 place-items-center rounded-md border bg-card text-muted-foreground">
          <Building2Icon className="size-4" aria-hidden />
        </span>
        <h1 className="text-xl leading-7 font-semibold tracking-[-0.01em]">{workspace.name}</h1>
        {partner ? (
          <span className="rounded-sm border px-1.5 text-xs leading-5 text-muted-foreground">
            Partner
          </span>
        ) : null}
        <span className="ml-auto text-muted-foreground">
          {partner
            ? `${people} ${people === 1 ? "person" : "people"}`
            : "ClearPath staff"}
        </span>
      </header>
      <div className="px-8 pb-8">
        <div className="rounded-lg border bg-card">
          <EmptyState
            icon={FolderOpenIcon}
            title="Nothing in this workspace yet"
            description="Submissions and folders appear here once someone creates them."
          />
        </div>
      </div>
    </>
  )
}

export default function WorkspacePage({ params }: PageProps<"/workspace/[workspaceId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Workspace params={params} />
    </Suspense>
  )
}
