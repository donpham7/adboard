import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import type { createClient } from "@/lib/supabase/server"
import type { Role } from "@/lib/auth/roles"

export type InviteForAccept = {
  id: string
  email: string
  role: Role
  status: "pending" | "accepted" | "revoked" | "expired"
  workspaceName: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Reads the invitation a link points to. Runs with the service role because
 * the person isn't signed in yet; the invitation id in the link is the secret
 * that lets them see their own email, role and workspace.
 */
export async function loadInvitation(id: unknown): Promise<InviteForAccept | null> {
  if (typeof id !== "string" || !UUID.test(id)) return null
  const admin = createAdminClient()
  const { data } = await admin
    .from("invitations")
    .select("id, email, role, status, workspaces(name)")
    .eq("id", id)
    .maybeSingle()
  if (!data) return null
  return {
    id: data.id,
    email: data.email.toLowerCase(),
    role: data.role,
    status: data.status,
    workspaceName: data.workspaces?.name ?? null,
  }
}

/** True while an accepted account has no name yet (setup not finished). */
export async function needsSetup(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle()
  return Boolean(data) && !data!.full_name
}
