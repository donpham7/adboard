import { Building2Icon, FolderOpenIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { cn } from "cn"

import { DataTable } from "@/components/common/data-table"
import { EmptyState } from "@/components/common/empty-state"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { PersonAvatar } from "@/components/common/person-avatar"
import { ContentTypeIcon } from "@/components/submissions/content-type-icon"
import { StatusBadge } from "@/components/submissions/status-badge"
import { canCreateSubmissions, isCompliance } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { formatExact, formatWhen } from "@/lib/format"
import type { SubmissionStatus } from "@/lib/submissions/labels"
import { isUuid } from "@/lib/submissions/validate"
import { createClient } from "@/lib/supabase/server"

import { NewSubmissionDialog } from "./new-submission-dialog"

export const metadata: Metadata = { title: "Workspace" }

/** Status tabs (design: All, In review, Changes requested, Approved, with counts). */
const TABS = [
  { key: "all", label: "All" },
  { key: "in_review", label: "In review" },
  { key: "changes_requested", label: "Changes requested" },
  { key: "approved", label: "Approved" },
] as const
type TabKey = (typeof TABS)[number]["key"]

function parseTab(value: unknown): TabKey {
  return TABS.some((t) => t.key === value) ? (value as TabKey) : "all"
}

async function Workspace({
  params,
  searchParams,
}: {
  params: PageProps<"/workspace/[workspaceId]">["params"]
  searchParams: PageProps<"/workspace/[workspaceId]">["searchParams"]
}) {
  const user = await getCurrentUser()
  const { workspaceId } = await params
  const tab = parseTab((await searchParams).status)
  if (!isUuid(workspaceId)) notFound()

  const supabase = await createClient()
  // RLS: only workspaces and submissions this person can see come back.
  const [{ data: workspace }, { data: rows }] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id, name, kind, workspace_members(count)")
      .eq("id", workspaceId)
      .maybeSingle(),
    supabase
      .from("submissions")
      .select(
        `id, title, status, content_type, updated_at,
         current:submission_versions!submissions_current_version_fk(version_number),
         sender:profiles!submissions_submitted_by_fkey(full_name, email)`,
      )
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false })
      .limit(500),
  ])
  if (!workspace) notFound()

  const people = workspace.workspace_members[0]?.count ?? 0
  const partner = workspace.kind === "affiliate"
  // Nothing goes to compliance until it's sent, so reviewers don't see drafts.
  const visible = (rows ?? []).filter((r) => !(isCompliance(user.role) && r.status === "draft"))
  const count = (key: TabKey) =>
    key === "all" ? visible.length : visible.filter((r) => r.status === key).length
  const shown = tab === "all" ? visible : visible.filter((r) => r.status === tab)
  const canCreate = canCreateSubmissions(user.role)

  return (
    <>
      <header className="flex items-center gap-3 px-8 pt-6 pb-2">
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
          {partner ? `${people} ${people === 1 ? "person" : "people"}` : "ClearPath staff"}
        </span>
        {canCreate ? (
          <NewSubmissionDialog workspaceId={workspace.id} workspaceName={workspace.name} />
        ) : null}
      </header>

      <nav aria-label="Filter by status" className="mx-8 flex gap-4 border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "all" ? `/workspace/${workspace.id}` : `/workspace/${workspace.id}?status=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "relative inline-flex h-10 items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground",
              tab === t.key &&
                "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary",
            )}
          >
            {t.label}
            {t.key !== "all" && count(t.key) > 0 ? (
              <span className="text-xs text-muted-foreground tabular-nums">{count(t.key)}</span>
            ) : null}
          </Link>
        ))}
      </nav>

      <div className="px-8 py-6">
        {shown.length === 0 ? (
          <div className="rounded-lg border bg-card">
            {visible.length === 0 ? (
              <EmptyState
                icon={FolderOpenIcon}
                title="Nothing in this workspace yet"
                description={
                  canCreate
                    ? "Start with New submission. Drafts stay here until you send them for review."
                    : "Submissions appear here once they’re sent for review."
                }
              />
            ) : (
              <EmptyState
                icon={FolderOpenIcon}
                title="Nothing with this status"
                description="Try All to see everything in this workspace."
              />
            )}
          </div>
        ) : (
          <DataTable
            label={`Submissions in ${workspace.name}`}
            head={[
              { label: "Name" },
              { label: "Status", className: "w-48" },
              { label: "Version", className: "w-20" },
              { label: "Updated", className: "w-32" },
              { label: "Sent by", className: "w-40" },
            ]}
          >
            {shown.map((row) => {
              const sender = row.sender?.full_name || row.sender?.email || "—"
              return (
                <tr key={row.id} className="relative hover:bg-background">
                  <td className="px-3">
                    <Link
                      href={`/submissions/${row.id}`}
                      className="flex items-center gap-2 font-medium after:absolute after:inset-0"
                    >
                      <ContentTypeIcon type={row.content_type} className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{row.title}</span>
                    </Link>
                  </td>
                  <td className="px-3">
                    <StatusBadge status={row.status as SubmissionStatus} plain />
                  </td>
                  <td className="px-3 text-muted-foreground tabular-nums">
                    {row.current?.version_number ?? "—"}
                  </td>
                  <td className="px-3 whitespace-nowrap text-muted-foreground">
                    <time dateTime={row.updated_at} title={formatExact(row.updated_at)}>
                      {formatWhen(row.updated_at)}
                    </time>
                  </td>
                  <td className="px-3">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <PersonAvatar name={sender} />
                      <span className="truncate">{sender}</span>
                    </span>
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

export default function WorkspacePage({
  params,
  searchParams,
}: PageProps<"/workspace/[workspaceId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Workspace params={params} searchParams={searchParams} />
    </Suspense>
  )
}
