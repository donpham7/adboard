import "server-only"

import { createClient } from "@supabase/supabase-js"

import type { Database } from "./database.types"
import { getServiceRoleKey, getSupabasePublicEnv } from "./env"

/**
 * Service-role client. It bypasses Row-Level Security, so use it only for the
 * writes the database reserves for the server (auth admin calls, invite links,
 * check results, audit, notifications) after the caller's own permission has
 * been checked with their normal client.
 */
export function createAdminClient() {
  const { url } = getSupabasePublicEnv()
  return createClient<Database>(url, getServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
