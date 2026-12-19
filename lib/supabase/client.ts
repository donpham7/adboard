import { createBrowserClient } from "@supabase/ssr"

import type { Database } from "./database.types"
import { getSupabasePublicEnv } from "./env"

/** Supabase client for Client Components (runs in the browser). */
export function createClient() {
  const { url, anonKey } = getSupabasePublicEnv()
  return createBrowserClient<Database>(url, anonKey)
}
