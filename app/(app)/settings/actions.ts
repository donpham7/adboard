"use server"

import { refresh } from "next/cache"

import { addableToPartnerWorkspace, canManagePeople } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { createInviteLink, deleteUnacceptedAccount } from "@/lib/invites/links"
import { parseInvite, type InviteFieldErrors } from "@/lib/invites/validate"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

// Every action re-checks the caller with their own Supabase client: the
// database's access rules decide what they may do. The service role is used
// only afterwards, for the auth calls the database can't make.

async function manager() {
  const user = await getCurrentUser()
  if (!canManagePeople(user.role)) throw new Error("Not allowed")
  return user
}

export type InviteState = {
  fieldErrors?: InviteFieldErrors
  error?: string
  link?: string
  email?: string
  /** What was typed, so the form keeps it after an error. */
  values?: { email: string; workspaceId: string }
}

export async function inviteUser(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const user = await manager()
  const values = {
    email: String(formData.get("email") ?? ""),
    workspaceId: String(formData.get("workspaceId") ?? ""),
  }
  const parsed = parseInvite(user.role, {
    email: formData.get("email"),
    role: formData.get("role"),
    workspaceId: formData.get("workspaceId"),
  })
  if (!parsed.ok) return { fieldErrors: parsed.errors, values }
  const { email, role, workspaceId } = parsed.value

  const supabase = await createClient()
  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle()
  if (existing) {
    return {
      values,
      fieldErrors: {
        email: "This person already has access. Add them to a workspace instead.",
      },
    }
  }

  const { data: invitation, error } = await supabase
    .from("invitations")
    .insert({ email, role, workspace_id: workspaceId, invited_by: user.id })
    .select("id, email")
    .single()
  if (error) {
    if (error.code === "23505") {
      return {
        values,
        fieldErrors: {
          email: "There’s already an invite waiting for this email. Copy its link from the list.",
        },
      }
    }
    return { error: "We couldn’t create the invite. Try again.", values }
  }

  try {
    const link = await createInviteLink(invitation)
    refresh()
    return { link, email }
  } catch {
    // Don't leave a pending invite nobody can use.
    await createAdminClient()
      .from("invitations")
      .update({ status: "revoked" })
      .eq("id", invitation.id)
    return {
      values,
      error:
        "We couldn’t make an invite link for this email. It may already belong to an account that never finished joining.",
    }
  }
}

export async function copyInviteLink(
  invitationId: string
): Promise<{ link: string } | { error: string }> {
  await manager()
  const supabase = await createClient()
  // RLS: only invitations this person sent or may send.
  const { data: invitation } = await supabase
    .from("invitations")
    .select("id, email")
    .eq("id", invitationId)
    .eq("status", "pending")
    .maybeSingle()
  if (!invitation) return { error: "This invite is no longer waiting." }
  try {
    return { link: await createInviteLink(invitation) }
  } catch {
    return { error: "We couldn’t make a new link. Try again." }
  }
}

export async function cancelInvite(invitationId: string): Promise<{ error?: string }> {
  await manager()
  const supabase = await createClient()
  const { data: invitation } = await supabase
    .from("invitations")
    .update({ status: "revoked" })
    .eq("id", invitationId)
    .eq("status", "pending")
    .select("email")
    .maybeSingle()
  if (!invitation) return { error: "This invite is no longer waiting." }
  await deleteUnacceptedAccount(invitation.email)
  refresh()
  return {}
}

export type WorkspaceState = { error?: string; ok?: boolean }

export async function createPartnerWorkspace(
  _prev: WorkspaceState,
  formData: FormData
): Promise<WorkspaceState> {
  const user = await manager()
  const name = String(formData.get("name") ?? "").trim()
  if (!name) return { error: "Enter the partner’s name." }
  if (name.length > 120) return { error: "Use a shorter name." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("workspaces")
    .insert({ name, kind: "affiliate", created_by: user.id })
  if (error) return { error: "We couldn’t create the workspace. Try again." }
  refresh()
  return { ok: true }
}

export async function addWorkspaceMember(
  workspaceId: string,
  userId: string
): Promise<{ error?: string }> {
  const user = await manager()
  const supabase = await createClient()

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("kind")
    .eq("id", workspaceId)
    .maybeSingle()
  if (workspace?.kind !== "affiliate") {
    return { error: "People are added to partner workspaces only." }
  }

  const { data: person } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle()
  if (!person || !addableToPartnerWorkspace(user.role).includes(person.role)) {
    return { error: "This person can’t be added to a partner workspace." }
  }

  const { error } = await supabase
    .from("workspace_members")
    .insert({ workspace_id: workspaceId, user_id: userId, added_by: user.id })
  if (error) {
    if (error.code === "23505") return { error: "They’re already in this workspace." }
    return { error: "We couldn’t add them. Try again." }
  }
  refresh()
  return {}
}
