import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { PageHeader } from "@/components/common/page-header"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { PersonAvatar } from "@/components/common/person-avatar"
import { Button } from "@/components/ui/button"
import {
  ROLE_LABEL,
  addableToPartnerWorkspace,
  canManagePeople,
  canManageRules,
  invitableRoles,
  type Role,
} from "@/lib/auth/roles"
import { requireRole, type CurrentUser } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import { cn } from "cn"

import { InviteDialog } from "./invite-dialog"
import { RuleDialog } from "./rules/rule-dialog"
import { RulesTab } from "./rules/rules-tab"
import { ProductTermsTab } from "./terms/product-terms-tab"
import { PendingInviteActions } from "./pending-invite-actions"
import { AddPersonDialog, NewWorkspaceDialog } from "./workspace-dialogs"

export const metadata: Metadata = { title: "Settings" }

type Tab = "people" | "workspaces" | "rules" | "terms"
const TABS: Tab[] = ["people", "workspaces", "rules", "terms"]

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })

async function loadPeople(user: CurrentUser) {
  const supabase = await createClient()
  let people = supabase
    .from("profiles")
    .select("id, email, full_name, role, workspace_members!workspace_members_user_id_fkey(workspaces(name, kind))")
    .order("full_name", { nullsFirst: false })
  // Affiliate managers manage partner users only.
  if (user.role === "affiliate_manager") people = people.eq("role", "affiliate_user")

  const [{ data: profiles }, { data: invites }] = await Promise.all([
    people,
    supabase
      .from("invitations")
      .select("id, email, role, created_at, workspaces(name)")
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  ])
  return { profiles: profiles ?? [], invites: invites ?? [] }
}

async function loadWorkspaces(user: CurrentUser) {
  const supabase = await createClient()
  const addable = addableToPartnerWorkspace(user.role)
  const [{ data: workspaces }, { data: candidates }] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id, name, kind, workspace_members(user_id, profiles!workspace_members_user_id_fkey(full_name, email))")
      .order("kind")
      .order("name"),
    supabase
      .from("profiles")
      .select("id, email, full_name, role")
      .in("role", addable)
      .order("full_name", { nullsFirst: false }),
  ])
  return { workspaces: workspaces ?? [], candidates: candidates ?? [] }
}

function TabLink({ tab, current, children }: { tab: Tab; current: Tab; children: React.ReactNode }) {
  const active = tab === current
  return (
    <Link
      href={`/settings?tab=${tab}`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex h-10 items-center font-medium text-muted-foreground hover:text-foreground",
        active &&
          "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary"
      )}
    >
      {children}
    </Link>
  )
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="h-8 border-b bg-background text-muted-foreground">
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:h-10 [&>tr]:border-b [&>tr:last-child]:border-b-0">{children}</tbody>
      </table>
    </div>
  )
}

async function PeopleTab({ user }: { user: CurrentUser }) {
  const { profiles, invites } = await loadPeople(user)
  return (
    <div className="flex flex-col gap-8">
      <Table head={["Name", "Role", "Workspaces"]}>
        {profiles.map((p) => {
          const name = p.full_name || p.email
          const workspaces = p.workspace_members
            .map((m) => m.workspaces?.name)
            .filter(Boolean)
            .join(", ")
          return (
            <tr key={p.id}>
              <td className="px-3 py-1.5">
                <div className="flex items-center gap-2.5">
                  <PersonAvatar name={name} size="md" />
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {name}
                      {p.id === user.id ? (
                        <span className="font-normal text-muted-foreground"> (you)</span>
                      ) : null}
                    </div>
                    {p.full_name ? (
                      <div className="truncate text-xs text-muted-foreground">{p.email}</div>
                    ) : null}
                  </div>
                </div>
              </td>
              <td className="px-3">{ROLE_LABEL[p.role as Role]}</td>
              <td className="px-3 text-muted-foreground">
                {workspaces || (p.role === "affiliate_user" ? "None yet" : "—")}
              </td>
            </tr>
          )
        })}
      </Table>

      <section className="flex flex-col gap-3">
        <h2 className="text-[15px] leading-[22px] font-semibold">Waiting to accept</h2>
        {invites.length === 0 ? (
          <p className="text-muted-foreground">No invites waiting.</p>
        ) : (
          <Table head={["Email", "Role", "Invited", ""]}>
            {invites.map((i) => (
              <tr key={i.id}>
                <td className="px-3 font-medium">{i.email}</td>
                <td className="px-3">
                  {ROLE_LABEL[i.role as Role]}
                  {i.workspaces?.name ? (
                    <span className="text-muted-foreground"> · {i.workspaces.name}</span>
                  ) : null}
                </td>
                <td className="px-3 text-muted-foreground tabular-nums">
                  <time dateTime={i.created_at} title={new Date(i.created_at).toLocaleString("en-US")}>
                    {dateFormat.format(new Date(i.created_at))}
                  </time>
                </td>
                <td className="px-3">
                  <PendingInviteActions id={i.id} email={i.email} />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </div>
  )
}

async function WorkspacesTab({ user }: { user: CurrentUser }) {
  const { workspaces, candidates } = await loadWorkspaces(user)
  return (
    <Table head={["Workspace", "People", ""]}>
      {workspaces.map((w) => {
        const partner = w.kind === "affiliate"
        const members = w.workspace_members
        const memberIds = new Set(members.map((m) => m.user_id))
        const names = members.map((m) => m.profiles?.full_name || m.profiles?.email).filter(Boolean)
        return (
          <tr key={w.id}>
            <td className="px-3">
              <Link href={`/workspace/${w.id}`} className="font-medium hover:underline">
                {w.name}
              </Link>
              {partner ? (
                <span className="ml-2 rounded-sm border px-1.5 text-xs leading-5 text-muted-foreground">
                  Partner
                </span>
              ) : null}
            </td>
            <td className="max-w-[360px] truncate px-3 text-muted-foreground" title={names.join(", ")}>
              {partner
                ? names.length
                  ? names.join(", ")
                  : "No one yet"
                : "All ClearPath staff"}
            </td>
            <td className="px-3 text-right">
              {partner ? (
                <AddPersonDialog
                  workspace={{ id: w.id, name: w.name }}
                  candidates={candidates
                    .filter((c) => !memberIds.has(c.id))
                    .map((c) => ({
                      id: c.id,
                      name: c.full_name || c.email,
                      label: `${c.full_name || c.email} · ${ROLE_LABEL[c.role as Role]}`,
                    }))}
                />
              ) : null}
            </td>
          </tr>
        )
      })}
    </Table>
  )
}

async function Settings({ searchParams }: { searchParams: PageProps<"/settings">["searchParams"] }) {
  const user = await requireRole(canManagePeople)
  const rulesAllowed = canManageRules(user.role)
  const asked = (await searchParams).tab
  let tab: Tab = TABS.find((t) => t === asked) ?? "people"
  if (!rulesAllowed && (tab === "rules" || tab === "terms")) tab = "people"

  let action: React.ReactNode
  if (tab === "people") {
    const supabase = await createClient()
    const { data: partners } = await supabase
      .from("workspaces")
      .select("id, name")
      .eq("kind", "affiliate")
      .order("name")
    action = <InviteDialog roles={invitableRoles(user.role)} partnerWorkspaces={partners ?? []} />
  } else if (tab === "workspaces") {
    action = <NewWorkspaceDialog />
  } else if (tab === "rules") {
    action = <RuleDialog trigger={<Button>Add rule</Button>} />
  }

  return (
    <>
      <PageHeader title="Settings" actions={action} className="pb-2" />
      <nav aria-label="Settings sections" className="mx-8 flex gap-4 border-b">
        <TabLink tab="people" current={tab}>
          People
        </TabLink>
        <TabLink tab="workspaces" current={tab}>
          Workspaces
        </TabLink>
        {rulesAllowed ? (
          <>
            <TabLink tab="rules" current={tab}>
              Rules
            </TabLink>
            <TabLink tab="terms" current={tab}>
              Product terms
            </TabLink>
          </>
        ) : null}
      </nav>
      <div className="px-8 py-6">
        {tab === "people" ? (
          <PeopleTab user={user} />
        ) : tab === "workspaces" ? (
          <WorkspacesTab user={user} />
        ) : tab === "rules" ? (
          <RulesTab />
        ) : (
          <ProductTermsTab />
        )}
      </div>
    </>
  )
}

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Settings searchParams={searchParams} />
    </Suspense>
  )
}
