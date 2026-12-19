import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

import { homePath, type Role } from "./roles"

/**
 * The home page for a signed-in user, or null when they have no profile (an
 * account without an accepted invitation).
 */
export async function resolveHomePath(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<string | null> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle()
  if (!profile) return null

  const role: Role = profile.role
  let workspaceId: string | null = null
  if (role === "marketer") {
    const { data } = await supabase
      .from("workspaces")
      .select("id")
      .eq("kind", "internal")
      .maybeSingle()
    workspaceId = data?.id ?? null
  } else if (role === "affiliate_user") {
    const { data } = await supabase
      .from("workspace_members")
      .select("workspace_id, created_at")
      .eq("user_id", userId)
      .order("created_at")
      .limit(1)
      .maybeSingle()
    workspaceId = data?.workspace_id ?? null
  }
  return homePath(role, workspaceId)
}

/**
 * Where to send someone right after they sign in: the page they asked for, or
 * their home page when they asked for none.
 */
export async function afterSignInPath(
  supabase: SupabaseClient<Database>,
  requested: string
): Promise<string> {
  if (requested !== "/") return requested
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims.sub
  return (userId && (await resolveHomePath(supabase, userId))) || "/"
}
