import "server-only"

import { createServerClient } from "@supabase/ssr"
import { io } from "next/cache"
import { cookies } from "next/headers"

import type { Database } from "./database.types"
import { getSupabasePublicEnv } from "./env"

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Create a new one per request; never share it between requests.
 */
export async function createClient() {
  const { url, anonKey } = getSupabasePublicEnv()
  const cookieStore = await cookies()
  // The auth library reads the clock (to check token expiry). With Cache
  // Components that must happen at request time, not while prerendering.
  await io()

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // Called from a Server Component, which cannot set cookies. Safe to
          // ignore: the proxy refreshes the session on every request.
        }
      },
    },
  })
}
