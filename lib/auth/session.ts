import "server-only"

import { notFound, redirect } from "next/navigation"
import { cache } from "react"

import { createClient } from "@/lib/supabase/server"

import { LOGIN_PATH, NO_ACCESS_PATH } from "./routes"
import type { Role } from "./roles"

export type CurrentUser = {
  id: string
  email: string
  name: string
  hasName: boolean
  role: Role
}

/**
 * The signed-in person, read once per request. The role comes from the
 * database (not the token), so a role change applies on the next page load.
 * Sends visitors without a session to sign-in, and accounts without a profile
 * to the no-access route (which signs them out).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims.sub
  if (!userId) redirect(LOGIN_PATH)

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", userId)
    .maybeSingle()
  if (!profile) redirect(NO_ACCESS_PATH)

  return {
    id: profile.id,
    email: profile.email,
    name: profile.full_name || profile.email,
    hasName: Boolean(profile.full_name),
    role: profile.role,
  }
})

/** The signed-in person if their role passes `allowed`; otherwise a 404. */
export async function requireRole(allowed: (role: Role) => boolean) {
  const user = await getCurrentUser()
  if (!allowed(user.role)) notFound()
  return user
}
