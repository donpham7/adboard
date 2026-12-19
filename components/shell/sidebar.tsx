import {
  BarChart3Icon,
  Building2Icon,
  GaugeIcon,
  InboxIcon,
  OctagonAlertIcon,
  SettingsIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react"

import { Logo } from "@/components/brand/logo"
import { Skeleton } from "@/components/ui/skeleton"
import {
  ROLE_LABEL,
  canManagePeople,
  canSeeDashboard,
  isCompliance,
} from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { HIGH_RISK_MIN } from "@/lib/queue/views"
import { createClient } from "@/lib/supabase/server"

import { AccountMenu } from "./account-menu"
import { NavLink, NavSection } from "./nav-link"

async function queueCounts(userId: string) {
  const supabase = await createClient()
  const inReview = () =>
    supabase
      .from("submissions")
      .select("id, workspaces!inner(kind)", { count: "exact", head: true })
      .eq("status", "in_review")
  const [mine, unassigned, high, partners] = await Promise.all([
    inReview().eq("assignee_id", userId),
    inReview().is("assignee_id", null),
    inReview().gte("risk_score", HIGH_RISK_MIN),
    inReview().eq("workspaces.kind", "affiliate"),
  ])
  return {
    mine: mine.count ?? 0,
    unassigned: unassigned.count ?? 0,
    high: high.count ?? 0,
    partners: partners.count ?? 0,
  }
}

/** The app shell's left rail (design/DESIGN.md "Sidebar"). */
export async function Sidebar() {
  const user = await getCurrentUser()
  const supabase = await createClient()
  const compliance = isCompliance(user.role)

  const [{ data: workspaces }, counts] = await Promise.all([
    // RLS returns only the workspaces this person can see.
    supabase.from("workspaces").select("id, name, kind").order("kind").order("name"),
    compliance ? queueCounts(user.id) : Promise.resolve(null),
  ])

  const visible = workspaces ?? []
  const orgName =
    user.role === "affiliate_user" && visible.length === 1
      ? visible[0].name
      : "ClearPath Financial"

  return (
    <SidebarFrame>
      <div className="flex items-center gap-2 px-3.5 pt-3 pb-2 font-medium">
        <Logo size={20} />
        <span className="min-w-0 flex-1 truncate">{orgName}</span>
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-1">
        {counts ? (
          <>
            <NavSection>To review</NavSection>
            <NavLink href="/queue?view=self" icon={<InboxIcon />} label="My queue" count={counts.mine} />
            <NavLink
              href="/queue?view=unassigned"
              icon={<UserIcon />}
              label="Unassigned"
              count={counts.unassigned}
            />
            <NavLink
              href="/queue?view=high-risk"
              icon={<OctagonAlertIcon />}
              label="High risk"
              count={counts.high}
            />
            <NavLink
              href="/queue?view=affiliates"
              icon={<UsersIcon />}
              label="From partners"
              count={counts.partners}
            />
          </>
        ) : null}

        <NavSection>{visible.length === 1 ? "Workspace" : "Workspaces"}</NavSection>
        {visible.map((w) => (
          <NavLink
            key={w.id}
            href={`/workspace/${w.id}`}
            icon={<Building2Icon />}
            label={w.name}
            match="prefix"
          />
        ))}

        {canSeeDashboard(user.role) || user.role === "affiliate_manager" ? (
          <>
            <NavSection>Reports</NavSection>
            {canSeeDashboard(user.role) ? (
              <NavLink href="/dashboard" icon={<BarChart3Icon />} label="Dashboard" />
            ) : null}
            <NavLink href="/scorecards" icon={<GaugeIcon />} label="Partner scorecards" />
          </>
        ) : null}
      </nav>

      <div className="flex flex-col gap-0.5 border-t border-sidebar-border p-2">
        {canManagePeople(user.role) ? (
          <NavLink href="/settings" icon={<SettingsIcon />} label="Settings" />
        ) : null}
        <AccountMenu name={user.name} email={user.email} roleLabel={ROLE_LABEL[user.role]} />
      </div>
    </SidebarFrame>
  )
}

function SidebarFrame({ children }: { children: React.ReactNode }) {
  return (
    <aside className="flex h-full w-[var(--sidebar-width)] flex-none flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      {children}
    </aside>
  )
}

export function SidebarSkeleton() {
  return (
    <SidebarFrame>
      <div className="flex flex-col gap-3 p-3.5" aria-hidden>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-3 h-3 w-16" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
        <Skeleton className="mt-3 h-3 w-20" />
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-4 w-3/4" />
        ))}
      </div>
    </SidebarFrame>
  )
}
